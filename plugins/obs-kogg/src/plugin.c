/* SPDX-License-Identifier: GPL-2.0-or-later */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <shellapi.h>
#include <obs-module.h>
#include <stdio.h>
#include "server.h"
#include "update-process.h"
OBS_DECLARE_MODULE()
MODULE_EXPORT const char *obs_module_name(void) { return "KOGG Connect"; }
MODULE_EXPORT const char *obs_module_description(void) { return "Local offline presentation source for KOGG Presenter"; }
MODULE_EXPORT const char *obs_module_author(void) { return "KOGG MEDIA (Africa)"; }
typedef struct { obs_source_t *self,*browser;uint32_t width,height;char url[512]; } kogg_source;
static bool ready;
static bool manual_install;
static wchar_t updater[4096];


// The source also runs in libobs-only hosts. Load the optional UI separately,
// after OBS has finished loading obs-browser and before it restores layout.
static HMODULE live_library;
static void (*live_show)(void);
static void (*live_refresh)(void);

void obs_module_post_load(void)
{
 if(!ready || live_library || !GetModuleHandleW(L"obs-frontend-api.dll"))return;
 char *path=obs_module_file("KOGG Live.dll");
 // OBS portable may supply a relative data path. DLL_LOAD_DIR requires
 // a fully qualified path, including on machines with non-ASCII usernames.
 wchar_t wide[4096],absolute[4096];
 DWORD length=0;
 if(path && MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,path,-1,wide,4096))
  length=GetFullPathNameW(wide,4096,absolute,NULL);
 if(length && length<4096){
  live_library=LoadLibraryExW(absolute,NULL,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
  if(!live_library)blog(LOG_WARNING,"[KOGG] KOGG Live.dll load failed (Windows %lu)",GetLastError());
 }else blog(LOG_WARNING,"[KOGG] KOGG Live.dll missing from plugin data");
 bfree(path);
 if(live_library){
  typedef bool (*register_fn)(bool (*)(char *,unsigned));
  register_fn attach=(register_fn)(void *)GetProcAddress(live_library,"kogg_live_register");
  live_show=(void (*)(void))GetProcAddress(live_library,"kogg_live_show");
  live_refresh=(void (*)(void))GetProcAddress(live_library,"kogg_live_refresh");
  if(!attach || !live_show || !live_refresh)
   blog(LOG_WARNING,"[KOGG] KOGG Live.dll missing required entry points");
  else if(attach(kogg_live_session)){
   kogg_native_available(true);
   return;
  }
  live_show=NULL;
  live_refresh=NULL;
  FreeLibrary(live_library);
  live_library=NULL;
 }
 blog(LOG_WARNING,"[KOGG] Native dock unavailable. Use the control dock URL in source properties.");
}
static bool open_live(obs_properties_t *props,obs_property_t *p,void *unused)
{
 (void)props;(void)p;(void)unused;
 if(live_show)live_show();
 return false;
}

static void find_updater(void)
{
 char *file=obs_module_file("KOGG Update.exe");
 if(file)MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,file,-1,updater,4096);
 bfree(file);
 if(!updater[0])return;
 for(wchar_t *p=updater;*p;++p)if(*p==L'/')*p=L'\\';
 wchar_t system[MAX_PATH];
 const wchar_t suffix[]=L"\\obs-studio\\plugins\\kogg-connect\\data\\KOGG Update.exe";
 manual_install=true;
 if(SUCCEEDED(SHGetFolderPathW(NULL,CSIDL_COMMON_APPDATA,NULL,SHGFP_TYPE_CURRENT,system))
    && wcslen(system)+wcslen(suffix)<MAX_PATH){
  wcscat(system,suffix);
  manual_install=_wcsicmp(updater,system)!=0;
 }
}

static bool install_update(obs_properties_t *props,obs_property_t *property,void *unused)
{
 (void)props;(void)property;(void)unused;
 kogg_run_updater(updater,manual_install?L"--install --manual":L"--install",0);
 return false;
}
static BOOL CALLBACK dismiss_prompt(HWND window,LPARAM unused) {
 (void)unused;
 wchar_t name[16];
 if(GetClassNameW(window,name,16)&&!wcscmp(name,L"#32770")){
  PostMessageW(window,WM_COMMAND,IDNO,0);
  return FALSE;
 }
 return TRUE;
}
static void CALLBACK approval_timer(HWND window,UINT message,UINT_PTR id,DWORD time) {
 (void)window;(void)message;(void)id;(void)time;
 if(!kogg_approval_pending())EnumThreadWindows(GetCurrentThreadId(),dismiss_prompt,0);
}
static bool approve_output(void) {
 UINT_PTR timer=SetTimer(NULL,0,500,approval_timer);
 if(!timer)return false;
 int button=MessageBoxW(NULL,L"Allow KOGG Presenter to send slides to OBS?\n\nChoose Yes if you just clicked Output in KOGG Presenter on this computer. OBS will remember this connection.",L"KOGG Connect for OBS",MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION|MB_TOPMOST);
 KillTimer(NULL,timer);
 return button==IDYES;
}
static const char *name(void *unused) { (void)unused;return "KOGG Presenter"; }
static void update(void *data,obs_data_t *settings) {
 kogg_source *s=data;char token[65],url[512];kogg_reader_key(token,sizeof(token));const char *feed=obs_data_get_string(settings,"feed");
 const char *q=!strcmp(feed,"alerts")?"&overlay=1&layers=overlays":!strcmp(feed,"broadcast")?"&overlay=1&feed=broadcast":"";
 if(!strcmp(feed,"transparent"))obs_data_set_string(settings,"feed","full");
 snprintf(url,sizeof(url),"http://127.0.0.1:%d/display.html?obsconnect=1%s#%s",KOGG_PORT,q,token);
 const char *canvas=obs_data_get_string(settings,"canvas");
 uint32_t w=1920,h=1080;
 if(!strcmp(canvas,"hd")){w=1280;h=720;}
 else if(!strcmp(canvas,"portrait")){w=1080;h=1920;}
 else if(!strcmp(canvas,"uhd")){w=3840;h=2160;}
 if(s->browser&&s->width==w&&s->height==h&&!strcmp(s->url,url))return;
 s->width=w;s->height=h;snprintf(s->url,sizeof(s->url),"%s",url);
 obs_data_t *d=obs_data_create();obs_data_set_string(d,"url",url);obs_data_set_string(d,"css","");obs_data_set_int(d,"width",w);obs_data_set_int(d,"height",h);obs_data_set_int(d,"fps",30);obs_data_set_bool(d,"shutdown",false);obs_data_set_bool(d,"restart_when_active",false);obs_data_set_bool(d,"reroute_audio",false);
 if(s->browser)obs_source_update(s->browser,d);else{s->browser=obs_source_create_private("browser_source","KOGG bundled display",d);if(s->browser)obs_source_add_active_child(s->self,s->browser);}obs_data_release(d);
}
static void *create(obs_data_t *settings,obs_source_t *source) { if(!ready)return NULL;kogg_source *s=bzalloc(sizeof(*s));s->self=source;update(s,settings);if(!s->browser){bfree(s);return NULL;}kogg_reader_count(1);return s; }
static void destroy(void *data) { kogg_source *s=data;if(!s)return;obs_source_remove_active_child(s->self,s->browser);obs_source_release(s->browser);kogg_reader_count(-1);bfree(s); }
static void render(void *data,gs_effect_t *effect) { (void)effect;kogg_source *s=data;if(s->browser)obs_source_video_render(s->browser); }
static void enumerate(void *data,obs_source_enum_proc_t callback,void *param) { kogg_source *s=data;if(s->browser)callback(s->self,s->browser,param); }
static uint32_t width(void *data) { return ((kogg_source*)data)->width; }
static uint32_t height(void *data) { return ((kogg_source*)data)->height; }
static void defaults(obs_data_t *s) { obs_data_set_default_string(s,"feed","full");obs_data_set_default_string(s,"canvas","fhd"); }
static void show_code(obs_properties_t *props) {
 char code[100];
 kogg_pair_code(code,sizeof(code));
 obs_property_set_description(obs_properties_get(props,"pair"),code);
}
static bool new_code(obs_properties_t *props,obs_property_t *p,void *unused) {
 (void)p;(void)unused;
 kogg_new_code();
 show_code(props);
 obs_property_set_description(obs_properties_get(props,"copycode"),"Copy pairing code");
 return true;
}
static bool copy_text(const char *code) {
 bool copied=false;
 HWND window=GetActiveWindow();
 if(window){
  HGLOBAL payload=GlobalAlloc(GMEM_MOVEABLE,(strlen(code)+1)*sizeof(wchar_t));
  if(payload){
   wchar_t *clipboard_text=GlobalLock(payload);
   if(clipboard_text){
    for(unsigned i=0;i<=strlen(code);i++)clipboard_text[i]=(unsigned char)code[i];
    GlobalUnlock(payload);
    if(OpenClipboard(window)){
     copied=EmptyClipboard()&&SetClipboardData(CF_UNICODETEXT,payload)!=NULL;
     CloseClipboard();
    }
   }
   if(!copied)GlobalFree(payload);
  }
 }
 return copied;
}
// Use a fixed public destination. No data from the scene or private dock URL.
static bool open_support(obs_properties_t *props,obs_property_t *p,void *unused) {
 (void)props;(void)unused;
 const char *url="https://wa.me/2348140458787?text=Hi%20Ukeme%2C%20I%20need%20help%20with%20KOGG%20Presenter%20in%20OBS.";
 if((INT_PTR)ShellExecuteA(NULL,"open",url,NULL,NULL,SW_SHOWNORMAL)>32)return false;
 obs_property_set_description(p,copy_text(url)?"WhatsApp link copied - paste in your browser":"Could not open WhatsApp - try again");
 return true;
}
static bool copy_dock(obs_properties_t *props,obs_property_t *p,void *unused) {
 (void)props;(void)unused;
 char key[65],url[150];kogg_dock_key(key,sizeof(key));
 snprintf(url,sizeof(url),"http://127.0.0.1:8767/dock.html#%s",key);
 bool copied=key[0]&&copy_text(url);
 obs_property_set_description(p,copied?"Private URL copied - paste in Docks > Custom Browser Docks":"Copy control dock URL (try again)");
 return true;
}
static bool copy_code(obs_properties_t *props,obs_property_t *p,void *unused) {
 (void)unused;
 char code[100];
 if(!kogg_pair_code(code,sizeof(code))){
  kogg_new_code();
  kogg_pair_code(code,sizeof(code));
  show_code(props);
 }
 bool copied=strlen(code)==8&&copy_text(code);
 obs_property_set_description(p,copied?"Pairing code copied":"Copy pairing code (try again)");
 return true;
}
static bool revoke(obs_properties_t *props,obs_property_t *p,void *unused) {
 (void)p;(void)unused;
 kogg_revoke();
 if(live_refresh)live_refresh();
 show_code(props);
 obs_property_set_description(obs_properties_get(props,"copycode"),"Copy pairing code");
 return true;
}
static obs_properties_t *properties(void *data) {
 (void)data;obs_properties_t *p=obs_properties_create();obs_properties_add_text(p,"help","Click Output in KOGG Presenter and approve the first connection. Use this code in Stream only if you need to pair manually.",OBS_TEXT_INFO);char code[100];kogg_pair_code(code,sizeof(code));obs_properties_add_text(p,"pair",code,OBS_TEXT_INFO);

 obs_properties_add_button(p,"copycode","Copy pairing code",copy_code);obs_properties_add_button(p,"newcode","New pairing code",new_code);obs_properties_add_button(p,"revoke","Disconnect and forget all presenters",revoke);
 obs_property_t *feed=obs_properties_add_list(p,"feed","Source content",OBS_COMBO_TYPE_LIST,OBS_COMBO_FORMAT_STRING);obs_property_list_add_string(feed,"Presentation","full");obs_property_list_add_string(feed,"Separate broadcast","broadcast");obs_property_list_add_string(feed,"Name tags and notices only","alerts");
 obs_property_t *canvas=obs_properties_add_list(p,"canvas","Canvas resolution",OBS_COMBO_TYPE_LIST,OBS_COMBO_FORMAT_STRING);
 obs_property_list_add_string(canvas,"Full HD (1920 x 1080)","fhd");
 obs_property_list_add_string(canvas,"HD (1280 x 720)","hd");
 obs_property_list_add_string(canvas,"Vertical (1080 x 1920)","portrait");
 obs_property_list_add_string(canvas,"4K (3840 x 2160)","uhd");
 if(live_show)obs_properties_add_button(p,"opendock","Open KOGG Live",open_live);
 else obs_properties_add_button(p,"copydock","Copy control dock URL",copy_dock);
 if(updater[0])obs_properties_add_button(p,"update","Check for updates",install_update);
 obs_properties_add_button(p,"whatsapp","WhatsApp support",open_support);
 obs_properties_add_text(p,"hint","Set background, transparency and lower-third position in KOGG Presenter under Display layout. Reuse this source in other scenes with Add existing.",OBS_TEXT_INFO);return p;
}
static struct obs_source_info source={.id="kogg_presenter",.type=OBS_SOURCE_TYPE_INPUT,.output_flags=OBS_SOURCE_VIDEO|OBS_SOURCE_CUSTOM_DRAW|OBS_SOURCE_DO_NOT_DUPLICATE,.get_name=name,.create=create,.destroy=destroy,.get_width=width,.get_height=height,.get_defaults=defaults,.get_properties=properties,.update=update,.video_render=render,.enum_active_sources=enumerate,.icon_type=OBS_ICON_TYPE_BROWSER};
bool obs_module_load(void) {
 find_updater();

 char *root=obs_module_file("renderer"),*folder=obs_module_config_path(""),*config=obs_module_config_path("connection.json");
 if(folder){wchar_t wide[2048];MultiByteToWideChar(CP_UTF8,0,folder,-1,wide,2048);CreateDirectoryW(wide,NULL);}ready=root&&config&&kogg_server_start(root,config,approve_output);bfree(root);bfree(folder);bfree(config);
 if(!ready){blog(LOG_ERROR,"[KOGG] Could not start local connection on port %d",KOGG_PORT);return false;}
 obs_register_source(&source);
 if(updater[0])kogg_run_updater(updater,manual_install?L"--notify --manual":L"--notify",0);
 return true;
}
void obs_module_unload(void) {
 if(ready)kogg_server_stop();
 ready=false;
 if(live_library)FreeLibrary(live_library);
 live_library=NULL;live_show=NULL;live_refresh=NULL;
}
