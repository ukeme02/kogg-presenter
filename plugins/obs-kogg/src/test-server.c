/* Native transport integration harness; not shipped in the installer. */
#include <stdio.h>
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include "server.h"
static volatile LONG decision;
static bool approve(void) {
 while(kogg_approval_pending()){
  LONG result=InterlockedExchange(&decision,0);
  if(result)return result>0;
  Sleep(10);
 }
 return false;
}
int main(int argc,char **argv){if(argc!=3||!kogg_server_start(argv[1],argv[2],approve))return 2;char code[100],key[65],dock[65];kogg_dock_key(dock,sizeof(dock));kogg_pair_code(code,sizeof(code));kogg_reader_key(key,sizeof(key));printf("{\"code\":\"%s\",\"reader\":\"%s\",\"dock\":\"%s\"}\n",code,key,dock);fflush(stdout);char input[20];while(fgets(input,sizeof(input),stdin)){if(input[0]=='q')break;
 if(input[0]=='l'){
  char url[160]={0};kogg_native_available(true);
  if(!kogg_live_session(url,sizeof(url)))return 3;
  printf("{\"url\":\"%s\"}\n",url);fflush(stdout);continue;
 }
 if(input[0]=='c')kogg_live_session(NULL,0);
 if(input[0]=='r')kogg_revoke();if(input[0]=='n')kogg_new_code();if(input[0]=='s')kogg_reader_count(1);if(input[0]=='a')InterlockedExchange(&decision,1);if(input[0]=='d')InterlockedExchange(&decision,-1);kogg_pair_code(code,sizeof(code));printf("{\"code\":\"%s\"}\n",code);fflush(stdout);}kogg_server_stop();return 0;}
