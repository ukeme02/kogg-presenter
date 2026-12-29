package africa.kogg.presenter.mobile.test;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.Presentation;
import android.content.Context;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.ImageReader;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.content.pm.ActivityInfo;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.TextView;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

// Run only against the local signed preview. All test input stays within the app.
public final class PresenterTest extends Instrumentation {
    private Activity activity;
    private WebView view;
    private DisplayManager displays;
    private VirtualDisplay output;
    private ImageReader sink;
    private String stage="launch";
    private boolean receiverTest;
    private boolean remoteTest;
    private boolean onlineTest,updateTest,studioTest;
    private int passed;
    private static final String TARGET="africa.kogg.presenter.mobile";

    @Override public void onCreate(Bundle args){
        super.onCreate(args);
        receiverTest=args!=null&&"yes".equals(args.getString("receiver"));
        remoteTest=args!=null&&"yes".equals(args.getString("remote"));
        onlineTest=args!=null&&"yes".equals(args.getString("online"));
        updateTest=args!=null&&"yes".equals(args.getString("update"));
        studioTest=args!=null&&"yes".equals(args.getString("studio"));
        start();
    }
    private void log(String msg){
        Bundle b=new Bundle(); b.putString("stream","\n"+msg+"\n"); sendStatus(0,b);
    }
    private void pass(String name){passed++;log("PASS "+name);}
    private void require(boolean ok,String reason){
        if(!ok)throw new AssertionError(reason);
    }
    private void safeDisplay(){
        for(android.view.Display d:displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION))
            require(d.getState()==android.view.Display.STATE_OFF||(output!=null&&d.getDisplayId()==output.getDisplay().getDisplayId()),"Physical display active, aborting rehearsal");
    }
    private String eval(String expr)throws Exception{
        safeDisplay();
        CountDownLatch done=new CountDownLatch(1);
        AtomicReference<String> result=new AtomicReference<>();
        String script="(()=>{const el=id=>document.getElementById(id),find=name=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===name&&b.offsetWidth&&!b.disabled);try{return ("+expr+");}catch(e){return 'exception:'+e.name;}})()";
        runOnMainSync(()->view.evaluateJavascript(script,value->{result.set(value);done.countDown();}));
        require(done.await(6,TimeUnit.SECONDS),"WebView timeout");
        String reply=result.get();
        require(reply!=null&&!reply.contains("exception:"),"Script exception during "+stage);
        return reply;
    }
    private void until(String expr)throws Exception{
        long deadline=SystemClock.elapsedRealtime()+12500;
        do{
            if("true".equals(eval(expr)))return;
            SystemClock.sleep(100);
        }while(SystemClock.elapsedRealtime()<deadline);
        throw new AssertionError("Condition timed out: "+expr);
    }
    private void action(String code)throws Exception{
        require("true".equals(eval("(()=>{"+code+";return true})()")),"Action failed");
        SystemClock.sleep(105);
    }
    private void tap(String text)throws Exception{action("find('"+text+"').click()");}
    private void press(String id)throws Exception{action("el('"+id+"').click()");}
    private void verse(String book,int ch,int v)throws Exception{tap(book);tap(""+ch);tap(""+v);}
    private void preview(String phrase)throws Exception{until("el('preview').innerText.includes('"+phrase+"')");}
    private void loaded()throws Exception{
        until("document.getElementById('ready')?.textContent==='Offline library'&&document.querySelectorAll('#list button').length===66");
        until("document.documentElement.scrollWidth<=innerWidth+1");
    }
    private void simulateDisplay(){
        simulateDisplay(1280,720);
    }
    private void simulateDisplay(int w,int h){
        safeDisplay();
        sink=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
        sink.setOnImageAvailableListener(r->{try(android.media.Image im=r.acquireLatestImage()){}catch(IllegalStateException ignored){}},new Handler(Looper.getMainLooper()));
        output=displays.createVirtualDisplay("KOGG rehearsal",w,h,160,sink.getSurface(),
            DisplayManager.VIRTUAL_DISPLAY_FLAG_PRESENTATION|DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY);
        require(output!=null,"Private virtual display unavailable");
    }
    private void closeDisplay(){
        if(output!=null){output.release();output=null;}
        if(sink!=null){sink.close();sink=null;}
    }
    private void audience(String phrase,String label)throws Exception{
        safeDisplay();
        String expected=phrase.isEmpty()?"":new org.json.JSONArray("["+eval("el('preview').querySelector('.words')?.textContent")+"]").getString(0);
        require(expected.contains(phrase),"Unexpected local preview for "+label);
        java.lang.reflect.Field field=activity.getClass().getDeclaredField("audience");field.setAccessible(true);
        long deadline=SystemClock.elapsedRealtime()+4000;
        do{
            AtomicReference<Boolean> ok=new AtomicReference<>(false);
            runOnMainSync(()->{
                try{
                    Presentation screen=(Presentation)field.get(activity);
                    if(screen==null||!screen.isShowing()||screen.getDisplay().getDisplayId()!=output.getDisplay().getDisplayId())return;
                    ViewGroup root=screen.findViewById(android.R.id.content);
                    ViewGroup frame=(ViewGroup)root.getChildAt(0);
                    TextView words=(TextView)frame.getChildAt(0),ref=(TextView)frame.getChildAt(1);
                    if(words.getWidth()<=0||words.getLayout()==null)return;
                    String body=words.getText().toString(),title=ref.getText().toString();
                    boolean fit=words.getLayout().getHeight()<=words.getHeight()+2&&ref.getBottom()<=frame.getHeight()
                        &&ref.getLayout()!=null&&ref.getLayout().getHeight()<=ref.getHeight()+2;
                    ok.set(phrase.isEmpty()?body.isEmpty()&&title.isEmpty():body.equals(expected)&&title.contains(label)&&fit);
                }catch(Exception ignored){}
            });
            if(ok.get())return;
            SystemClock.sleep(80);
        }while(SystemClock.elapsedRealtime()<deadline);
        throw new AssertionError("External output did not match "+label);
    }

    private void receiver()throws Exception{
        stage="software QR";
        // Substitute only the camera feed. The APK still loads its actual
        // QR decoder, establishes the real connection and waits for each ACK.
        byte[] buf=new byte[8192];
        java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
        try(java.io.InputStream stream=getContext().getAssets().open("test-qr.png")){
            for(int n;(n=stream.read(buf))>0;){bytes.write(buf,0,n);}
        }
        String image=android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);
        action("const im=new Image();im.src='data:image/png;base64,"+image+"';"+
            "const canvas=document.createElement('canvas');canvas.width=canvas.height=750;"+
            "const fake=async()=>{await im.decode();const ctx=canvas.getContext('2d');"+
            "const draw=()=>ctx.drawImage(im,0,0,750,750);draw();const stream=canvas.captureStream(8);"+
            "const timer=setInterval(()=>stream.active?draw():clearInterval(timer),150);return stream};"+
            "const devices=navigator.mediaDevices;Object.defineProperty(devices,'getUserMedia',{value:fake});"+
            "if(navigator.mediaDevices.getUserMedia!==fake)throw Error();window.fixtureReady=true");
        until("window.fixtureReady===true");
        if(remoteTest){
            stage="Remote code";
            press("remoteMode");press("remoteScan");until("!el('remoteScreen').hidden");
            pass("Bundled scanner recognises the operator code");
            stage="Remote connected";
            String next="el('remoteFrame').contentDocument.querySelector('[data-command=next]')";
            until(next+"?.disabled===false");
            action(next+".click()");
            pass("Remote sent Next");
            SystemClock.sleep(1200);
            press("leaveRemote");until("el('remoteScreen').hidden&&el('remoteLink').value===''");
            pass("Returned to standalone without retaining the link");
            return;
        }
        press("connect");press("scan");
        try{until("el('out').textContent==='TV linked'");}
        catch(AssertionError e){
            log("Pairing result "+eval("el('linkStatus').textContent.slice(0,80)+' '+el('toast').textContent.slice(0,80)"));
            throw e;
        }
        pass("Bundled QR decoder and live TV pairing");
        action("el('options').close()");
        verse("John",3,16);
        SystemClock.sleep(800);
        stage="TV live";
        tap("Go live");preview("3:16");acknowledged();
        stage="TV private preview";
        verse("Romans",8,28);preview("3:16");SystemClock.sleep(800);
        stage="TV navigation";
        press("next");preview("3:17");acknowledged();
        press("blank");preview("Screen blank");acknowledged();
        press("blank");preview("3:17");acknowledged();
        pass("Phone live, private preview, Next, Blank and Resume");
        press("connect");press("disconnect");
        until("el('out').textContent==='Display'");SystemClock.sleep(900);
        pass("Phone disconnect");
    }
    private void acknowledged()throws Exception{
        until("el('out').textContent==='TV linked'&&el('linkStatus').textContent.includes('received')");
        SystemClock.sleep(950);
    }
    private void checkStudioDisplay(String expected)throws Exception{
        java.lang.reflect.Field field=activity.getClass().getDeclaredField("audience");
        field.setAccessible(true);
        WebView operator=view;
        try{
            AtomicReference<WebView> screenView=new AtomicReference<>();
            for(int i=0;i<40&&screenView.get()==null;i++){
                runOnMainSync(()->{
                    try{
                        Presentation p=(Presentation)field.get(activity);
                        if(p!=null&&p.isShowing()){
                            ViewGroup group=p.findViewById(android.R.id.content);
                            if(group.getChildAt(0) instanceof WebView)screenView.set((WebView)group.getChildAt(0));
                        }
                    }catch(Exception ignored){}
                });
                SystemClock.sleep(100);
            }
            require(screenView.get()!=null,"Missing audience renderer");
            view=screenView.get();
            until(expected);
        }finally{view=operator;}
    }
    private void studio()throws Exception{
        stage="Online lyrics on phone";
        tap("Lyrics");
        action("el('query').value='Way Maker';el('query').dispatchEvent(new Event('input'));el('songOnline').click()");
        until("Array.from(document.querySelectorAll('.song-hit')).some(b=>b.innerText.includes('Lyrics ready'))");
        action("Array.from(document.querySelectorAll('.song-hit')).find(b=>b.innerText.includes('Lyrics ready')).click()");
        until("!!find('Edit lyrics')&&el('list').children.length>0");
        action("el('list').querySelector('button').click()");
        until("!!find('Go live')&&el('onAir').textContent==='Standby'");
        pass("Online title search, loaded words, slide review and no automatic take");
        press("back");press("back");
        stage="Studio lyrics";
        press("fullStudio");
        String doc="el('operator').contentDocument";
        until(doc+".getElementById('modeChip').innerText==='Local'");
        action(doc+".querySelector('.tab[data-tab=songs]').click()");
        until(doc+".getElementById('songSearch').offsetWidth>0");
        action("const d="+doc+";d.getElementById('songSearch').value='Way Maker';d.getElementById('btnSearchLyricsOnline').click()");
        until(doc+".getElementById('lyricsOnlineResults').innerText.toLowerCase().includes('way maker')");
        pass("Full Presenter online lyrics with Local Mode selected");
        stage="Local Mode";
        runOnMainSync(()->{view.getSettings().setBlockNetworkLoads(true);view.setNetworkAvailable(false);});
        action("el('operator').contentWindow.location.reload()");
        SystemClock.sleep(1000);
        until("!el('operator').contentWindow.navigator.onLine");
        until(doc+".getElementById('modeChip').innerText==='Local'");
        until(doc+".getElementById('offlineStatus').textContent.includes('Ready offline')");
        require("true".equals(eval(doc+".getElementById('startGate').hidden")),"Mode gate blocked");
        pass("Full console opened in Local Mode with network disabled");
        action(doc+".getElementById('apkMore').click()");
        until(doc+".getElementById('btnDisplayLayout').offsetWidth>0");
        action("window.koggBack()");
        until(doc+".getElementById('apkActions').hidden&&!el('studio').hidden");
        pass("More opens layout controls and Back stays in Presenter");
        for(String deck:new String[]{"scripture","songs","notes","slides","service","stream","themes","tools"}){
            stage="Deck "+deck;
            String selector=doc+".querySelector('.tab[data-tab="+deck+"]')";
            until(selector+".offsetWidth>0");
            require("true".equals(eval(selector+".offsetHeight>=44&&"+selector+".getBoundingClientRect().bottom<=el('operator').clientHeight+1")),"Deck outside phone dock");
            action(selector+".click()");
            until(doc+".getElementById('tab-"+deck+"').offsetWidth>0");
            require("true".equals(eval(doc+".documentElement.scrollWidth<=el('operator').clientWidth+1")),"Console too wide");
            pass("Offline "+deck);
        }
        stage="Console output";
        action(doc+".querySelector('.tab[data-tab=scripture]').click()");
        action("const q="+doc+".getElementById('quickGo');q.value='John 3:16';q.dispatchEvent(new Event('input',{bubbles:true}))");
        until(doc+".querySelector('.quickgo-item.selected')!=null");
        action(doc+".querySelector('.quickgo-item.selected').click()");
        until("JSON.parse(localStorage.cp_live).mode==='normal'");
        action(doc+".getElementById('apkNext').click()");
        until(doc+".getElementById('apkCue').textContent.includes('John 3:17')");
        action(doc+".getElementById('apkPrev').click()");
        until(doc+".getElementById('apkCue').textContent.includes('John 3:16')");
        pass("Live bar Next and Back");
        action(doc+".getElementById('btnOpenDisplay').click()");
        until("!el('studioMirror').hidden&&el('studioMirror').contentDocument.getElementById('slideLabel').textContent.includes('John 3:16')");
        press("endStudioOutput");
        pass("Offline John 3:16 on built-in Output");
        stage="Full console projector";
        simulateDisplay();until("KOGGAndroid.connected()");
        press("studioOutput");
        checkStudioDisplay("el('slideLabel').textContent.includes('John 3:16')&&el('slideContent').textContent.includes('God so loved')");
        action(doc+".getElementById('btnBlank').click()");
        checkStudioDisplay("!el('slideContent').innerText.trim()||el('slideContent').offsetWidth===0");
        press("studioOutput");closeDisplay();until("!KOGGAndroid.connected()");
        pass("Full console external 720p renderer, verse, Blank, close");
        action("const old=window.confirm;window.confirm=()=>true;try{el('quickReturn').click()}finally{window.confirm=old}");
        until("el('studio').hidden&&el('studioMirror').hidden&&el('fullStudio').offsetWidth>0");
        pass("In-app Output and return to phone");
    }
    private void exercise()throws Exception{
        displays=(DisplayManager)getTargetContext().getSystemService(Context.DISPLAY_SERVICE);
        safeDisplay();
        activity=startActivitySync(new Intent().setClassName(TARGET,TARGET+".MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        runOnMainSync(()->{ViewGroup root=activity.findViewById(android.R.id.content);view=(WebView)root.getChildAt(0);});
        loaded();
        until("typeof KOGGAndroid==='object'&&el('install').hidden&&!el('scan').hidden");
        require("false".equals(eval("KOGGAndroid.connected()")),"Native output connected to inactive display");
        log("WebView viewport "+eval("innerWidth+'x'+innerHeight"));
        pass("APK library, 66 books, native bridge and viewport");
        if(receiverTest||remoteTest){receiver();return;}
        if(studioTest){studio();return;}
        if(onlineTest){
            stage="Online Bible";
            action("el('query').value='John 3:16';el('edition').value='ibibio';el('edition').dispatchEvent(new Event('change'))");
            until("el('list').innerText.includes('Abasi')&&!el('edition').disabled");
            pass("Online Ibibio reference loaded");
            action("el('query').value='Sia Abasi';el('query').dispatchEvent(new Event('input'))");
            SystemClock.sleep(400);
            until("el('list').innerText.includes('John 3:16')");
            pass("Online Ibibio phrase search");
            action("el('edition').value='kjv';el('edition').dispatchEvent(new Event('change'))");
            until("!el('edition').disabled");
            if(updateTest){
                stage="Production Android feed";
                press("checkUpdate");
                until("el('updateState').innerText.includes('latest Android preview')");
                pass("Android update feed");
            }
            return;
        }
        stage="offline";
        runOnMainSync(()->{view.getSettings().setBlockNetworkLoads(true);view.setNetworkAvailable(false);view.reload();});
        SystemClock.sleep(1100);
        loaded();
        until("navigator.onLine===false");
        pass("WebView offline restart with external network loads blocked");
        stage="scripture";
        verse("John",3,16);preview("begin");tap("Go live");preview("God so loved");
        press("next");preview("3:17");press("prev");preview("3:16");
        press("blank");preview("Screen blank");press("blank");preview("3:16");
        pass("John 3:16, private preview, Go live, Next, Back, Blank and Resume");
        stage="speech";
        action("window.koggSpeech(['Sam chapter twenty three verse won'])");
        until("el('title').textContent.includes('23:1')");preview("3:16");press("back");
        action("window.koggSpeech(['Romans eight twenty eight','John three seventeen'])");
        until("el('list').innerText.includes('Romans 8:28')&&el('list').innerText.includes('John 3:17')&&!find('Go live')");preview("3:16");
        pass("Corrected and ambiguous speech transcripts stay private");
        stage="hymns";
        tap("Lyrics");
        action("el('query').value='Amazing Grace';el('query').dispatchEvent(new Event('input'))");
        SystemClock.sleep(380);
        action("el('list').querySelector('button').click()");
        action("el('list').querySelector('button').click()");
        tap("Go live");until("el('preview').innerText.toLowerCase().includes('grace')");
        pass("Offline hymn search and playback");
        stage="mirror";
        tap("Scripture");verse("John",3,16);tap("Go live");
        press("mirror");press("enter");until("document.body.classList.contains('mirror')&&el('projection').innerText.includes('3:16')");
        action("el('projection').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'PageDown'}))");
        until("el('projection').innerText.includes('3:17')");
        press("cover");until("!el('projection').innerText");press("cover");
        action("el('projection').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter'}))");
        until("el('quit').offsetWidth>0");press("quit");preview("3:17");
        pass("Mirror on phone, clicker navigation, Blank and exit");
        stage="compact panel";
        simulateDisplay(240,296);
        SystemClock.sleep(700);
        until("!KOGGAndroid.connected()&&el('out').textContent==='Display'");
        closeDisplay();SystemClock.sleep(400);
        pass("An active miniature panel does not take the projector slot");
        stage="external display";
        simulateDisplay();until("el('out').textContent==='HDMI linked'");audience("","");
        pass("Private 720p virtual display attaches blank with a verse already live");
        stage="external scripture";
        verse("John",3,16);audience("","");tap("Go live");audience("God so loved","John 3:16");
        press("blank");audience("","");press("blank");audience("God so loved","John 3:16");
        pass("Native Android presentation, reference, blank and resume");
        stage="external long verse";
        String original=eval("el('edition').value");
        try{
            action("el('edition').value='bsb';el('edition').dispatchEvent(new Event('change'))");
            until("!el('edition').disabled&&el('edition').value==='bsb'");
            verse("Esther",8,9);tap("Go live");preview("Esther 8:9");
            until("el('preview').querySelector('.frame').offsetHeight<=el('preview').offsetHeight");
            audience("royal scribes","Esther 8:9");
            pass("BSB long verse fits both phone preview and virtual 720p output");
            stage="landscape";
            int initial=activity.getRequestedOrientation();
            try{
                runOnMainSync(()->activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
                until("innerWidth>innerHeight&&document.documentElement.scrollWidth<=innerWidth+1");
                press("mirror");press("enter");
                until("el('projection').innerText.includes('Esther 8:9')&&el('projection').querySelector('.frame').offsetHeight<=el('projection').clientHeight");
                stage="mirror shortcuts";
                until("el('mirrorArrow').offsetWidth>=44&&el('mirrorBar').hidden");
                press("mirrorArrow");
                until("el('barExit').offsetWidth>0&&el('barExit').getBoundingClientRect().right<=innerWidth");
                until("el('projection').querySelector('.frame').getBoundingClientRect().bottom<=el('mirrorBar').getBoundingClientRect().top");
                press("barChapters");
                until("el('title').textContent.includes('Esther')&&el('title').textContent.includes('Chapter')");
                until("el('projection').querySelector('.frame').getBoundingClientRect().left>=el('console').getBoundingClientRect().right");
                tap("8");tap("10");audience("royal scribes","Esther 8:9");
                tap("Go live");preview("Esther 8:10");
                press("mirrorArrow");press("barVerses");
                until("el('title').textContent.includes('Esther 8')&&el('list').querySelector('[aria-current]').textContent==='10'");
                tap("9");tap("Go live");preview("Esther 8:9");
                press("mirrorArrow");press("barBooks");
                until("el('list').querySelectorAll('button').length===66");
                verse("John",3,16);tap("Go live");preview("John 3:16");
                press("cover");until("el('mirrorArrow').hidden&&el('mirrorBar').hidden&&!el('projection').innerText");
                press("cover");press("mirrorArrow");press("barExit");
                until("el('projection').hidden&&el('mirrorArrow').hidden&&el('mirrorBar').hidden");
                pass("Landscape edge arrow, Chapters, Verses, Books, Go live, Blank and Exit");
                verse("Esther",8,9);tap("Go live");press("mirror");press("enter");
                stage="landscape";
                action("el('projection').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter'}))");
                until("el('quit').offsetWidth>0&&el('quit').getBoundingClientRect().bottom<=innerHeight+1");
                press("quit");preview("Esther 8:9");
                audience("royal scribes","Esther 8:9");
                pass("Landscape rotation, long text and mirror controls");
            }finally{
                runOnMainSync(()->activity.setRequestedOrientation(initial));
            }
        }finally{
            if(original.equals("\"kjv\"")||original.equals("\"bsb\"")){
                action("el('edition').value="+original+";el('edition').dispatchEvent(new Event('change'))");
                until("!el('edition').disabled");
            }
        }
        stage="external reconnect";
        closeDisplay();SystemClock.sleep(600);until("el('out').textContent==='Display'");
        simulateDisplay();until("el('out').textContent==='HDMI linked'");audience("","");
        pass("External display reconnect requires a fresh cue");
    }
    @Override public void onStart(){
        Bundle results=new Bundle();
        boolean ok=false;
        try{exercise();ok=true;}catch(Throwable err){
            results.putString("failure",stage+" / "+err.getClass().getSimpleName()+" / "+(err instanceof AssertionError?err.getMessage():"Android test failure"));
        }finally{
            closeDisplay();
            if(activity!=null)runOnMainSync(()->activity.finish());
            results.putInt("checks",passed);results.putBoolean("success",ok);
            finish(ok?Activity.RESULT_OK:Activity.RESULT_CANCELED,results);
        }
    }
}
