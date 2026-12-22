// Windows: 다른 앱이 Windows에 알려 주는 재생 상태(시스템 미디어 제어, SMTC)를 읽고 재생·멈춤·넘기기·이동을 보낸다.
// 표준 출력으로 한 줄에 JSON 하나씩 보낸다: {"t":"state","s":{...}|null}, {"t":"thumb","key":..,"b64":..}, {"t":"error","m":..}
// 표준 입력으로 명령을 받는다: toggle, play, pause, next, prev, seek <ms>. 입력이 닫히면(앱이 꺼지면) 끝낸다.
// Windows에 들어 있는 .NET Framework의 csc.exe로 만든다(smtc.js가 처음 쓸 때 한 번 만든다). 그래서 C# 5 문법만 쓴다.
using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;

static class Smtc {
  static readonly Stream Out = Console.OpenStandardOutput();
  static readonly AutoResetEvent Wake = new AutoResetEvent(true);
  static readonly MD5 Md5 = MD5.Create();
  static Regex match;
  static GlobalSystemMediaTransportControlsSessionManager mgr;
  static GlobalSystemMediaTransportControlsSession hooked;
  static string lastState = "", lastKey, lastThumb;
  static DateTime thumbUntil = DateTime.MinValue;
  static volatile bool artDirty;

  static int Main(string[] args) {
    match = new Regex(args.Length > 0 ? args[0] : "_crx_cinhi[a-p]*knlkffjgod", RegexOptions.IgnoreCase);
    mgr = Get(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
    mgr.SessionsChanged += (s, e) => Wake.Set();
    new Thread(Commands) { IsBackground = true }.Start();
    while (true) {
      try { Publish(); } catch (Exception e) { Send("{\"t\":\"error\",\"m\":" + Str(Inner(e).Message) + "}"); }
      // Windows가 바뀌었다고 알려 줄 때 깬다. 곡이 바뀐 직후 몇 초는 커버가 늦게 바뀌므로 자주 다시 본다
      Wake.WaitOne(DateTime.UtcNow < thumbUntil ? 400 : 15000);
    }
  }

  // Windows의 비동기 작업이 끝나기를 기다린다 (대개 몇 ms). .NET의 변환 도우미(AsTask)는 Windows SDK 없이는 컴파일할 수 없어 직접 기다린다
  static T Get<T>(IAsyncOperation<T> op) {
    var until = DateTime.UtcNow.AddSeconds(4);
    while (op.Status == AsyncStatus.Started) {
      if (DateTime.UtcNow > until) throw new TimeoutException("Windows가 응답하지 않음");
      Thread.Sleep(2);
    }
    if (op.Status != AsyncStatus.Completed) throw op.ErrorCode ?? new Exception("Windows가 요청을 처리하지 못함");
    return op.GetResults();
  }
  static Exception Inner(Exception e) { while (e.InnerException != null) e = e.InnerException; return e; }

  // 이름이 맞는 앱 가운데 재생 중인 것을 먼저 고른다
  static GlobalSystemMediaTransportControlsSession Pick() {
    GlobalSystemMediaTransportControlsSession first = null;
    foreach (var s in mgr.GetSessions()) {
      if (!match.IsMatch(s.SourceAppUserModelId ?? "")) continue;
      var info = s.GetPlaybackInfo();
      if (info != null && info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) return s;
      if (first == null) first = s;
    }
    return first;
  }

  static void Hook(GlobalSystemMediaTransportControlsSession s) {
    if (hooked != null && s != null && hooked.SourceAppUserModelId == s.SourceAppUserModelId) return;
    hooked = s;
    if (s == null) return;
    s.MediaPropertiesChanged += (x, e) => { artDirty = true; Wake.Set(); };
    s.PlaybackInfoChanged += (x, e) => Wake.Set();
    s.TimelinePropertiesChanged += (x, e) => Wake.Set();
  }

  static void Publish() {
    var s = Pick();
    Hook(s);
    if (s == null) {
      lastKey = null; lastThumb = null;
      if (lastState != "") { lastState = ""; Send("{\"t\":\"state\",\"s\":null}"); }
      return;
    }
    var p = Get(s.TryGetMediaPropertiesAsync());
    var info = s.GetPlaybackInfo();
    var tl = s.GetTimelineProperties();
    var c = info.Controls;
    string app = s.SourceAppUserModelId ?? "", status = info.PlaybackStatus.ToString(), title = p.Title ?? "", artist = p.Artist ?? "", album = p.AlbumTitle ?? "";
    long pos = (long)tl.Position.TotalMilliseconds, end = (long)tl.EndTime.TotalMilliseconds;
    long at = (long)(tl.LastUpdatedTime.UtcDateTime - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
    string key = app + "\n" + title + "\n" + artist;

    if (key != lastKey) { lastKey = key; thumbUntil = DateTime.UtcNow.AddSeconds(8); artDirty = true; }
    if (artDirty || DateTime.UtcNow < thumbUntil) {
      artDirty = false;
      byte[] art = Thumb(p);
      string sig = art == null ? "" : BitConverter.ToString(Md5.ComputeHash(art));
      if (sig != lastThumb) {
        lastThumb = sig;
        Send("{\"t\":\"thumb\",\"key\":" + Str(key) + ",\"b64\":\"" + (art == null ? "" : Convert.ToBase64String(art)) + "\"}");
      }
    }

    // 달라졌을 때만 보낸다. 재생 중에는 위치가 계속 흐르므로 '곡이 시작한 때'(at - pos)가 1.5초 넘게 어긋날 때만 달라진 것으로 본다
    bool playing = status == "Playing";
    string sigState = key + "\n" + status + "\n" + album + "\n" + end + "\n" + c.IsNextEnabled + c.IsPreviousEnabled + c.IsPlaybackPositionEnabled + "\n" + (playing ? (long)Math.Round((at - pos) / 1500.0) : pos);
    if (sigState == lastState) return;
    lastState = sigState;
    Send("{\"t\":\"state\",\"s\":{\"app\":" + Str(app) + ",\"status\":" + Str(status) + ",\"title\":" + Str(title) + ",\"artist\":" + Str(artist) + ",\"album\":" + Str(album)
      + ",\"pos\":" + pos + ",\"end\":" + end + ",\"at\":" + at
      + ",\"next\":" + Bool(c.IsNextEnabled) + ",\"prev\":" + Bool(c.IsPreviousEnabled) + ",\"seek\":" + Bool(c.IsPlaybackPositionEnabled) + "}}");
  }

  static byte[] Thumb(GlobalSystemMediaTransportControlsSessionMediaProperties p) {
    if (p.Thumbnail == null) return null;
    using (var st = Get(p.Thumbnail.OpenReadAsync())) {
      if (st.Size == 0 || st.Size > 4 * 1024 * 1024) return null;
      using (var reader = new DataReader(st.GetInputStreamAt(0))) {
        var bytes = new byte[Get(reader.LoadAsync((uint)st.Size))];
        reader.ReadBytes(bytes);
        return bytes.Length > 0 ? bytes : null;
      }
    }
  }

  static void Commands() {
    var input = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
    string line;
    while ((line = input.ReadLine()) != null) {
      var parts = line.Trim().Split(new[] { ' ' }, 2, StringSplitOptions.RemoveEmptyEntries);
      if (parts.Length == 0) continue;
      try {
        var s = Pick();
        if (s == null) continue;
        switch (parts[0]) {
          case "toggle": Get(s.TryTogglePlayPauseAsync()); break;
          case "play": Get(s.TryPlayAsync()); break;
          case "pause": Get(s.TryPauseAsync()); break;
          case "next": Get(s.TrySkipNextAsync()); break;
          case "prev": Get(s.TrySkipPreviousAsync()); break;
          case "seek": Get(s.TryChangePlaybackPositionAsync(long.Parse(parts[1]) * 10000)); break; // 100ns 단위
        }
      } catch (Exception e) { Send("{\"t\":\"error\",\"m\":" + Str(parts[0] + ": " + Inner(e).Message) + "}"); }
      Wake.Set();
    }
    Environment.Exit(0);
  }

  static string Bool(bool b) { return b ? "true" : "false"; }
  // 한글 등은 \uXXXX로 바꿔 보내서 글자 인코딩에 영향받지 않게 한다
  static string Str(string s) {
    var b = new StringBuilder("\"");
    foreach (char ch in s) {
      if (ch == '"' || ch == '\\') b.Append('\\').Append(ch);
      else if (ch < 0x20 || ch > 0x7e) b.Append("\\u").Append(((int)ch).ToString("x4"));
      else b.Append(ch);
    }
    return b.Append('"').ToString();
  }
  static void Send(string json) {
    var bytes = Encoding.ASCII.GetBytes(json + "\n");
    lock (Out) { Out.Write(bytes, 0, bytes.Length); Out.Flush(); }
  }
}
