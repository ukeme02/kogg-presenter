package africa.kogg.presenter.mobile;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.os.*;
import android.speech.RecognizerIntent;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity implements DisplayManager.DisplayListener {
 private static final String HOST="appassets.androidplatform.net", HOME="https://"+HOST+"/mobile/index.html";
 private WebView phone;
 private DisplayManager displays;
 private volatile Audience audience;
 private PermissionRequest camera;
 private ValueCallback<Uri[]> imageResult;
 private boolean presenting;
 private static boolean internal(Uri u){
  return "https".equals(u.getScheme())&&HOST.equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null;
 }
 private static WebResourceResponse missing(){
  return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
 }
 // The production lyrics function is same-origin on the web. In the APK keep the
 // origin local and forward only an explicit, read-only lookup to that one route.
 private static WebResourceResponse lyrics(Uri u){
  String query=u.getEncodedQuery();
  if(query==null||query.length()>4096||!Arrays.asList("source-search","search","lookup","import","christian-search").contains(u.getQueryParameter("action")))return missing();
  java.net.HttpURLConnection connection=null;
  try{
   connection=(java.net.HttpURLConnection)new java.net.URL("https://kogg-presenter.pages.dev/api/lyrics?"+query).openConnection();
   connection.setInstanceFollowRedirects(false);connection.setUseCaches(false);
   connection.setConnectTimeout(4800);connection.setReadTimeout(10000);
   connection.setRequestProperty("Accept","application/json");
   int code=connection.getResponseCode();
   if((code>=300&&code<400)||connection.getContentType()==null||!connection.getContentType().toLowerCase(Locale.ROOT).contains("application/json"))return missing();
   try(InputStream in=code>=400?connection.getErrorStream():connection.getInputStream()){
    if(in==null)return missing();
    ByteArrayOutputStream body=new ByteArrayOutputStream();byte[] buffer=new byte[8192];
    for(int n;(n=in.read(buffer))!=-1;){if(body.size()+n>2000000)return missing();body.write(buffer,0,n);}
    return new WebResourceResponse("application/json","UTF-8",code,code<400?"OK":"Unavailable",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.toByteArray()));
   }
  }catch(IOException e){return missing();}finally{if(connection!=null)connection.disconnect();}
 }
 private WebViewClient bundledClient(){
  return new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    Uri u=req.getUrl();
    // Hand only the fixed KOGG chat target to Android, including taps inside
    // the operator and remote frames. Never navigate away from the operator.
    if(req.hasGesture() && "https".equals(u.getScheme()) && "wa.me".equals(u.getEncodedAuthority())
       && "/2348140458787".equals(u.getEncodedPath()) && u.getFragment()==null){
     String text=u.getQueryParameter("text");
     if(!Arrays.asList("Hi Ukeme, I need help with KOGG Presenter.",
         "Hi Ukeme, I need help with KOGG Presenter on my phone.",
         "Hi Ukeme, I need help with KOGG Presenter Community.",
         "Hi Ukeme, I need help with the KOGG Presenter phone remote.").contains(text))return true;
     Uri chat=new Uri.Builder().scheme("https").authority("wa.me").path("/2348140458787").appendQueryParameter("text",text).build();
     try{startActivity(new Intent(Intent.ACTION_VIEW,chat));}
     catch(ActivityNotFoundException ex){
      new AlertDialog.Builder(MainActivity.this).setTitle("WhatsApp support").setMessage("Open wa.me/2348140458787 in a browser to reach Ukeme.").setPositiveButton("Close",null).show();
     }
     return true;
    }
    if(!req.isForMainFrame())return !internal(u)||!Arrays.asList("/cloud-remote.html","/index.html","/display.html","/community.html","/wifi-remote/index.html","/wifi-remote/").contains(u.getPath());
    if(u.toString().equals(HOME))return false;
    boolean release=u.toString().equals("https://github.com/ukeme02/kogg-presenter/releases")||
      u.toString().matches("https://github[.]com/ukeme02/kogg-presenter/releases/download/android-v([0-9]{1,4}[.][0-9]{1,4}[.][0-9]{1,4}-preview)/kogg-presenter-\\1[.]apk");
    if(req.hasGesture()&&"https".equals(u.getScheme())&&(release||Arrays.asList("kogg-presenter.pages.dev","mobile-test.kogg-presenter.pages.dev").contains(u.getHost()))){
     try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException ignored){}
    }else if(internal(u)&&Arrays.asList("/data/bible-sources.txt","/data/hymnary-sources.txt").contains(u.getPath())){
     try(InputStream stream=getAssets().open(u.getPath().substring(1));Scanner reader=new Scanner(stream,"UTF-8").useDelimiter("\\A")){
      new AlertDialog.Builder(MainActivity.this).setTitle("Source credits").setMessage(reader.hasNext()?reader.next():"").setPositiveButton("Close",null).show();
     }catch(IOException ignored){}
    }
    return true;
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
    Uri u=req.getUrl();
    if(!req.isForMainFrame()&&"https".equals(u.getScheme())&&u.getUserInfo()==null&&u.getPort()==-1){
     if("ibzbtthorsjtkvlmzsps.supabase.co".equals(u.getHost())&&u.getPath().matches("/(auth|rest|storage|functions)/v1/.*"))return null;
     if("kogg-presenter.pages.dev".equals(u.getHost())&&"/api/scripture".equals(u.getPath()))return null;
     if("GET".equals(req.getMethod())){
      if(u.toString().equals("https://raw.githubusercontent.com/ukeme02/kogg-presenter/update-feeds/android.json"))return null;
      if(internal(u)&&"/api/lyrics".equals(u.getPath()))return lyrics(u);
      if(u.toString().matches("https://kogg-presenter[.]pages[.]dev/(mobile/android|data/(ibibio|hausa|yoruba|igbo|web|asv|darby|bbe|ylt|akjv|lsv|webster|msb|geneva1599|erv))[.]json"))return null;
      if(("lrclib.net".equals(u.getHost())&&u.getPath().startsWith("/api/"))||("api.lyrics.ovh".equals(u.getHost())&&u.getPath().matches("/(suggest|v1)/.*")))return null;
     }
    }
    if(!internal(u))return missing();
    String name=u.getPath().substring(1);
    if(name.endsWith("/")||name.isEmpty())name+="index.html";
    if(name.contains("..")||!name.matches("[A-Za-z0-9_./-]+"))return missing();
    String type=name.endsWith(".js")?"application/javascript":name.endsWith(".css")?"text/css":name.endsWith(".html")?"text/html":name.endsWith(".woff2")?"font/woff2":name.endsWith(".png")?"image/png":name.endsWith(".svg")?"image/svg+xml":name.endsWith(".webp")?"image/webp":name.endsWith(".json")?"application/json":"text/plain";
    try{return new WebResourceResponse(type,"UTF-8",getAssets().open(name));}catch(IOException err){return missing();}
   }
  };
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  displays=(DisplayManager)getSystemService(DISPLAY_SERVICE);
  phone=new WebView(this);
  phone.setBackgroundColor(Color.BLACK);
  phone.getSettings().setJavaScriptEnabled(true);
  phone.getSettings().setDomStorageEnabled(true);
  phone.getSettings().setAllowFileAccess(false);
  phone.getSettings().setAllowContentAccess(false);
  phone.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  phone.setWebViewClient(bundledClient());
  phone.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onJsConfirm(WebView view,String url,String message,JsResult result){
    if(!internal(Uri.parse(url)))return false;
    new AlertDialog.Builder(MainActivity.this).setTitle("KOGG Presenter").setMessage(message)
     .setPositiveButton(android.R.string.ok,(dialog,choice)->result.confirm())
     .setNegativeButton(android.R.string.cancel,(dialog,choice)->result.cancel())
     .setOnCancelListener(dialog->result.cancel()).show();
    return true;
   }
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(!HOME.equals(view.getUrl())||imageResult!=null)return false;
    imageResult=callback;
    Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
     .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    String[] types=params.getAcceptTypes();
    if(types.length>0&&Arrays.stream(types).allMatch(t->t.matches("[A-Za-z0-9.+-]+/[A-Za-z0-9.*+-]+")))choose.putExtra(Intent.EXTRA_MIME_TYPES,types);
    try{startActivityForResult(choose,33);}catch(ActivityNotFoundException e){callback.onReceiveValue(null);imageResult=null;}
    return true;
   }
   @Override public void onPermissionRequest(PermissionRequest request){
    if(camera!=null||!internal(request.getOrigin())||!Arrays.equals(request.getResources(),new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE})){request.deny();return;}
    if(checkSelfPermission(android.Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)request.grant(request.getResources());
    else{camera=request;requestPermissions(new String[]{android.Manifest.permission.CAMERA},41);}
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest request){if(camera==request)camera=null;}
  });
  phone.addJavascriptInterface(new Controls(),"KOGGAndroid");
  phone.setOnApplyWindowInsetsListener((v,insets)->{
   v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
   return insets.consumeSystemWindowInsets();
  });
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  setContentView(phone);phone.loadUrl(HOME);
 }
 @Override public void onRequestPermissionsResult(int code,String[] perm,int[] result){
  super.onRequestPermissionsResult(code,perm,result);
  if(code==41&&camera!=null){
   if(result.length==1&&result[0]==PackageManager.PERMISSION_GRANTED)camera.grant(camera.getResources());else camera.deny();
   camera=null;
  }
 }
 private final class Controls {
  @JavascriptInterface public void minimize(){runOnUiThread(()->moveTaskToBack(true));}
  @JavascriptInterface public void studioOutput(boolean on){
   Audience target=audience;
   if(target!=null)runOnUiThread(()->{if(target==audience)target.studio(on);});
  }
  @JavascriptInterface public boolean connected(){return audience!=null;}
  @JavascriptInterface public int releaseCode(){
   try{return getPackageManager().getPackageInfo(getPackageName(),0).versionCode;}
   catch(PackageManager.NameNotFoundException ex){return 0;}
  }
  @JavascriptInterface public void immersive(boolean enter){
   runOnUiThread(()->getWindow().getDecorView().setSystemUiVisibility(enter?View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY:View.SYSTEM_UI_FLAG_VISIBLE));
  }
  @JavascriptInterface public void show(String json){
   Audience target=audience;
   if(target!=null&&json!=null&&json.length()<130000)runOnUiThread(()->{if(target==audience)target.render(json);});
  }
  @JavascriptInterface public void speak(String locale){
   if(!locale.matches("en-(NG|GH|ZA|GB|US|IN)"))return;
   runOnUiThread(()->{
    Intent recognizer=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
     .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
     .putExtra(RecognizerIntent.EXTRA_LANGUAGE,locale).putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,4);
    try{startActivityForResult(recognizer,21);}catch(ActivityNotFoundException e){Toast.makeText(MainActivity.this,"Speech recognition unavailable. Use your keyboard.",Toast.LENGTH_LONG).show();}
   });
  }
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==33&&imageResult!=null){
   Uri pick=result==RESULT_OK&&data!=null?data.getData():null;
   ValueCallback<Uri[]> callback=imageResult;imageResult=null;
   ArrayList<Uri> selected=new ArrayList<>();
   if(pick!=null&&"content".equals(pick.getScheme()))selected.add(pick);
   else if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){
    ClipData clip=data.getClipData();
    for(int i=0;i<clip.getItemCount();i++){
     Uri uri=clip.getItemAt(i).getUri();
     if(uri!=null&&"content".equals(uri.getScheme()))selected.add(uri);
    }
   }
   callback.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));return;
  }
  if(request==21&&result==RESULT_OK&&data!=null){
   List<String> words=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
   phone.evaluateJavascript("window.koggSpeech("+(words==null?"[]":new JSONArray(words).toString())+")",null);
  }
 }
 @Override protected void onStart(){super.onStart();presenting=true;displays.registerDisplayListener(this,null);refresh();}
 @Override protected void onStop(){displays.unregisterDisplayListener(this);presenting=false;refresh();super.onStop();}
 @Override public void onBackPressed(){phone.evaluateJavascript("if(window.koggBack)window.koggBack();else KOGGAndroid.minimize()",null);}
 @Override protected void onDestroy(){phone.destroy();super.onDestroy();}
 @Override public void onDisplayAdded(int id){refresh();}
 @Override public void onDisplayChanged(int id){refresh();}
 @Override public void onDisplayRemoved(int id){refresh();}
 private Display activeScreen(){
  if(!presenting)return null;
  Display first=null;
  for(Display candidate:displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)){
   // Some handsets also advertise a miniature status panel as a projector.
   if(!candidate.isValid()||candidate.getState()!=Display.STATE_ON)continue;
   Display.Mode mode=candidate.getMode();
   if(Math.max(mode.getPhysicalWidth(),mode.getPhysicalHeight())<480)continue;
   // Keep an existing live output stable when Android reorders displays.
   if(audience!=null&&candidate.getDisplayId()==audience.getDisplay().getDisplayId())return candidate;
   if(first==null)first=candidate;
  }
  return first;
 }
 private void refresh(){
  Display screen=activeScreen();
  if((audience==null&&screen==null)||(audience!=null&&screen!=null&&audience.isShowing()&&screen.getDisplayId()==audience.getDisplay().getDisplayId()))return;
  if(audience!=null){
   audience.studio(false);audience.dismiss();audience=null;
  }
  if(screen!=null){
   try{Audience next=new Audience(this,screen);next.show();audience=next;}
   catch(WindowManager.InvalidDisplayException ignored){}
  }
  phone.evaluateJavascript("window.koggExternal?.("+(audience!=null)+")",null);
 }
 private final class Audience extends Presentation {
  private WebView output;
  void studio(boolean on){
   if(output!=null){
    WebView old=output;output=null;
    setContentView(frame);old.destroy();render("null");
   }
   if(!on)return;
   output=new WebView(getContext());output.setBackgroundColor(Color.BLACK);
   output.getSettings().setJavaScriptEnabled(true);output.getSettings().setDomStorageEnabled(true);
   output.getSettings().setAllowFileAccess(false);output.getSettings().setAllowContentAccess(false);
   output.getSettings().setMediaPlaybackRequiresUserGesture(false);
   output.setWebViewClient(bundledClient());setContentView(output);
   output.loadUrl("https://"+HOST+"/display.html?native=1");
  }
  private final TextView text,reference;
  private final LinearLayout frame;
  Audience(Context context,Display screen){
   super(context,screen,android.R.style.Theme_Material_NoActionBar_Fullscreen);
   frame=new LinearLayout(getContext());frame.setOrientation(LinearLayout.VERTICAL);
   frame.setGravity(Gravity.CENTER);frame.setBackgroundColor(Color.BLACK);
   text=new TextView(getContext());reference=new TextView(getContext());
   for(TextView t:new TextView[]{text,reference}){
    t.setGravity(Gravity.CENTER);t.setTypeface(Typeface.DEFAULT_BOLD);t.setIncludeFontPadding(false);
   }
   frame.addView(text,new LinearLayout.LayoutParams(-1,0,1f));frame.addView(reference,new LinearLayout.LayoutParams(-1,-2));
   setContentView(frame);
  }
  void render(String json){
   frame.setBackgroundColor(Color.BLACK);text.setText("");reference.setText("");
   try{
    JSONObject s=new JSONObject(json);String words=s.getString("text");if(words.length()>2400)return;
    boolean light="paper".equals(s.optString("look"))&&!s.has("image");
    frame.setBackgroundColor(light?0xfff8f2e6:"blue".equals(s.optString("look"))?0xff10294d:Color.BLACK);
    text.setTextColor(light?0xff231e16:Color.WHITE);reference.setTextColor(light?0xff694321:0xffb0cdff);
    int w=Math.max(320,frame.getWidth()),h=Math.max(200,frame.getHeight());
    String image=s.optString("image");
    if(image.startsWith("data:image/jpeg;base64,")&&image.length()<=112000){
     byte[] raw=android.util.Base64.decode(image.substring(23),android.util.Base64.DEFAULT);
     BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
     BitmapFactory.decodeByteArray(raw,0,raw.length,opts);
     if(opts.outWidth>0&&opts.outWidth<=1280&&opts.outHeight>0&&opts.outHeight<=1280){
      Bitmap source=BitmapFactory.decodeByteArray(raw,0,raw.length);
      if(source!=null){
       Bitmap surface=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
       Canvas canvas=new Canvas(surface);canvas.drawColor(Color.BLACK);
       float x=(float)w/source.getWidth(),y=(float)h/source.getHeight();
       float factor=words.isEmpty()?Math.min(x,y):Math.max(x,y);
       float dx=(w-source.getWidth()*factor)/2,dy=(h-source.getHeight()*factor)/2;
       canvas.drawBitmap(source,null,new RectF(dx,dy,w-dx,h-dy),new Paint(Paint.FILTER_BITMAP_FLAG));
       if(!words.isEmpty())canvas.drawColor(0x99000000);
       frame.setBackground(new android.graphics.drawable.BitmapDrawable(getContext().getResources(),surface));
      }
     }
    }
    boolean top="top".equals(s.optString("refTop"));
    if((frame.indexOfChild(reference)==0)!=top){frame.removeView(reference);frame.addView(reference,top?0:1);}
    frame.setPadding(w/18,h/15,w/18,h/15);
    int size=Math.min(8,Math.max(5,s.optInt("size",6)));
    text.setAutoSizeTextTypeUniformWithConfiguration(4,w*size/100,1,android.util.TypedValue.COMPLEX_UNIT_PX);
    reference.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX,Math.min(w*(float)Math.max(3.7,Math.min(5.5,s.optDouble("refSize",3.7)))/100,h*.095f));
    text.setText(words);reference.setText(s.optString("label"));
   }catch(JSONException|IllegalArgumentException ignored){}
  }
 }
}
