// SPDX-License-Identifier: GPL-2.0-or-later
// The only input is 16 kHz mono PCM piped from the selected OBS source.
// No default microphone, network requests, recordings, or free-form transcripts.
using System;
using System.IO;
using System.Linq;
using System.Speech.AudioFormat;
using System.Speech.Recognition;
using System.Threading;

class ScriptureAssist {
 static string Number(int n) {
  var units="zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".Split(' ');
  if(n<20)return units[n];
  if(n>=100)return "one hundred"+(n==100?"":" "+Number(n-100));
  return "zero ten twenty thirty forty fifty sixty seventy eighty ninety".Split(' ')[n/10]+(n%10==0?"":" "+units[n%10]);
 }
 // SAPI requests a length even for live PCM. There is no backing file.
 sealed class Feed:Stream {
  readonly Stream input=Console.OpenStandardInput();
  long at;
  public override long Length {get{return Int64.MaxValue;}}
  public override bool CanRead {get{return true;}}
  public override bool CanWrite {get{return false;}}
  public override bool CanSeek {get{return false;}}
  public override long Position {get{return at;}set{throw new NotSupportedException();}}
  public override int Read(byte[] b,int offset,int count){
   int got=0;
   while(got<count){
    int n=input.Read(b,offset+got,count-got);
    if(n==0)break;
    got+=n;at+=n;
   }
   return got;
  }
  public override void Flush(){}
  public override long Seek(long n,SeekOrigin origin){if(n==0&&origin==SeekOrigin.Current)return at;throw new NotSupportedException();}
  public override void SetLength(long n){throw new NotSupportedException();}
  public override void Write(byte[] b,int offset,int count){throw new NotSupportedException();}
 }
 static int Main(){
  try{
   var locale=SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(r=>r.Culture.TwoLetterISOLanguageName=="en");
   if(locale==null){Console.WriteLine("missing");return 2;}
   using(var engine=new SpeechRecognitionEngine(locale)){
    var books="Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|first Samuel|second Samuel|first Kings|second Kings|first Chronicles|second Chronicles|Ezra|Nehemiah|Esther|Job|Psalm|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|first Corinthians|second Corinthians|Galatians|Ephesians|Philippians|Colossians|first Thessalonians|second Thessalonians|first Timothy|second Timothy|Titus|Philemon|Hebrews|James|first Peter|second Peter|first John|second John|third John|Jude|Revelation".Split('|');
    var g=new GrammarBuilder(){Culture=locale.Culture};
    g.Append(new Choices(books));
    g.Append("chapter",0,1);
    g.Append(new Choices(Enumerable.Range(1,150).Select(Number).ToArray()));
    g.Append("verse",0,1);
    g.Append(new Choices(Enumerable.Range(1,176).Select(Number).ToArray()));
    engine.LoadGrammar(new Grammar(g));
    var done=new ManualResetEvent(false);
    engine.SpeechRecognized+=(s,e)=>{
     if(e.Result.Confidence>=0.42f)Console.WriteLine("match {0} {1}",(int)(100*e.Result.Confidence),e.Result.Text);
    };
    engine.RecognizeCompleted+=(s,e)=>done.Set();
    engine.SetInputToAudioStream(new Feed(),new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
    engine.RecognizeAsync(RecognizeMode.Multiple);
    Console.WriteLine("ready");
    done.WaitOne();
   }
   return 0;
  }catch(Exception e){Console.WriteLine("error "+e.GetType().Name);return 1;}
 }
}
