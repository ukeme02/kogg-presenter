/* Shared Windows updater. Use WinHTTP and the Windows download dialog. */
#define WIN32_LEAN_AND_MEAN
#define COBJMACROS
#include <windows.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <shellapi.h>
#include <shlobj.h>
#include <stdio.h>
#include <string.h>

#define MAX_INSTALLER_BYTES (512UL * 1024 * 1024)
#define KOGG_SITE L"kogg-presenter.pages.dev"
#define FEED_MIRROR L"raw.githubusercontent.com"
#define FEED_ROOT L"/ukeme02/kogg-presenter/update-feeds/"
#define RELEASE_ROOT L"/ukeme02/kogg-presenter/releases/download/"

/* Include the inherited IUnknown slots explicitly. Some Windows C headers
 * declare only the IProgressDialog methods even though COM requires both. */
#undef INTERFACE
#define INTERFACE KoggProgressDialog
DECLARE_INTERFACE_(KoggProgressDialog, IUnknown) {
    STDMETHOD(QueryInterface)(THIS_ REFIID id, void **object) PURE;
    STDMETHOD_(ULONG, AddRef)(THIS) PURE;
    STDMETHOD_(ULONG, Release)(THIS) PURE;
    STDMETHOD(StartProgressDialog)(THIS_ HWND parent, IUnknown *modeless, DWORD flags, LPCVOID reserved) PURE;
    STDMETHOD(StopProgressDialog)(THIS) PURE;
    STDMETHOD(SetTitle)(THIS_ PCWSTR title) PURE;
    STDMETHOD(SetAnimation)(THIS_ HINSTANCE module, UINT id) PURE;
    STDMETHOD_(BOOL, HasUserCancelled)(THIS) PURE;
    STDMETHOD(SetProgress)(THIS_ DWORD done, DWORD total) PURE;
    STDMETHOD(SetProgress64)(THIS_ ULONGLONG done, ULONGLONG total) PURE;
    STDMETHOD(SetLine)(THIS_ DWORD line, PCWSTR text, BOOL compact, LPCVOID reserved) PURE;
};
#undef INTERFACE

#ifdef KOGG_CONNECT
#define TITLE L"KOGG Connect"
#define UPDATE_MUTEX L"Local\\KOGGConnectUpdater"
#else
#define TITLE L"KOGG Presenter"
#define UPDATE_MUTEX L"Local\\KOGGPresenterUpdater"
#endif

struct release {
    char version[32];
    DWORD bytes;
    BYTE sha256[32];
};

static BOOL version_parts(const char *text, unsigned parts[3])
{
    int end = 0;
    return sscanf(text, "%4u.%4u.%4u-preview%n", &parts[0], &parts[1], &parts[2], &end) == 3
        && end > 0 && text[end] == 0 && strspn(text, "0123456789.") == (size_t)end - 8;
}

static BOOL newer(const char *target, const char *installed)
{
    unsigned next[3], current[3];
    if (!version_parts(target, next) || !version_parts(installed, current)) return FALSE;
    for (int i = 0; i < 3; ++i)
        if (next[i] != current[i]) return next[i] > current[i];
    return FALSE;
}

static int hex_digit(char value)
{
    if (value >= '0' && value <= '9') return value - '0';
    if (value >= 'a' && value <= 'f') return value - 'a' + 10;
    return -1;
}

enum { CURRENT = 0, UNAVAILABLE = 2, NEW_RELEASE = 10 };

static BOOL parse_manifest(const char *text, struct release *release)
{
    char digest[65], size[11];
    unsigned parts[3];
    int end = 0;
    if (sscanf(text, "%31[0-9.a-z-]%*1[\n]%10[0-9]%*1[\n]%64[0-9a-f]%n",
               release->version, size, digest, &end) != 3
        || strlen(digest) != 64 || strcmp(text + end, "\n")
        || !version_parts(release->version, parts)) return FALSE;
    unsigned long long bytes = _strtoui64(size, NULL, 10);
    if (bytes < 1024 || bytes > MAX_INSTALLER_BYTES) return FALSE;
    release->bytes = (DWORD)bytes;
    for (int i = 0; i < 32; ++i) {
        int hi = hex_digit(digest[2*i]), lo = hex_digit(digest[2*i+1]);
        if (hi < 0 || lo < 0) return FALSE;
        release->sha256[i] = (BYTE)((hi << 4) | lo);
    }
    return TRUE;
}

static HINTERNET open_get(HINTERNET connection, const wchar_t *path, DWORD *status)
{
    HINTERNET request = WinHttpOpenRequest(connection, L"GET", path, NULL, WINHTTP_NO_REFERER,
                                           WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE);
    if (!request) return NULL;
    DWORD disable = WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES;
    DWORD size = sizeof(*status);
    if (WinHttpSetOption(request, WINHTTP_OPTION_DISABLE_FEATURE, &disable, sizeof(disable))
        && WinHttpSendRequest(request, L"Cache-Control: no-cache\r\n", (DWORD)-1,
                              WINHTTP_NO_REQUEST_DATA, 0, 0, 0)
        && WinHttpReceiveResponse(request, NULL)
        && WinHttpQueryHeaders(request, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                               WINHTTP_HEADER_NAME_BY_INDEX, status, &size, WINHTTP_NO_HEADER_INDEX))
        return request;
    WinHttpCloseHandle(request);
    return NULL;
}

static int check_manifest(const char *text, struct release *release)
{
    if (!parse_manifest(text, release)) return UNAVAILABLE;
    return newer(release->version, KOGG_RELEASE) ? NEW_RELEASE : CURRENT;
}

static int read_feed(HINTERNET session, const wchar_t *host, const wchar_t *path,
                     struct release *release)
{
    HINTERNET connection = WinHttpConnect(session, host, INTERNET_DEFAULT_HTTPS_PORT, 0);
    if (!connection) return UNAVAILABLE;
    DWORD status = 0;
    HINTERNET request = open_get(connection, path, &status);
    int found = UNAVAILABLE;
    if (request && status == 200) {
        char manifest[256];
        DWORD count = 0;
        for (;;) {
            DWORD got;
            if (count == sizeof(manifest) - 1 ||
                !WinHttpReadData(request, manifest + count, sizeof(manifest) - 1 - count, &got)) break;
            if (!got) {
                manifest[count] = 0;
                if (strlen(manifest) == count) found = check_manifest(manifest, release);
                break;
            }
            count += got;
        }
    }
    if (request) WinHttpCloseHandle(request);
    WinHttpCloseHandle(connection);
    return found;
}

typedef int (*feed_reader)(HINTERNET, const wchar_t *, const wchar_t *, struct release *);

static int available(HINTERNET session, BOOL manual, struct release *release, feed_reader read)
{
#ifdef KOGG_CONNECT
    const wchar_t *file = manual ? L"connect-manual.txt" : L"connect.txt";
#else
    (void)manual;
    const wchar_t *file = L"presenter.txt";
#endif
    wchar_t path[128];
    swprintf(path, 128, L"/downloads/windows-updates/%ls", file);
    int result = read(session, KOGG_SITE, path, release);
    if (result != UNAVAILABLE) return result;

    /* The mirror supplies only version, byte count and digest. Asset hosts remain fixed. */
    swprintf(path, 128, FEED_ROOT L"%ls", file);
    return read(session, FEED_MIRROR, path, release);
}

static HINTERNET asset_request(HINTERNET session, const struct release *release,
                               BOOL manual, HINTERNET *connection)
{
    wchar_t host[128] = L"github.com", path[4096];
#ifdef KOGG_CONNECT
    swprintf(path, 4096, RELEASE_ROOT L"kogg-connect-v%hs/kogg-connect-%hs-windows-x64.%ls",
             release->version, release->version, manual ? L"zip" : L"exe");
#else
    (void)manual;
    swprintf(path, 4096, RELEASE_ROOT L"desktop-v%hs/kogg-presenter-%hs-windows-x64-setup.exe",
             release->version, release->version);
#endif
    for (int redirects = 0; redirects < 3; ++redirects) {
        *connection = WinHttpConnect(session, host, INTERNET_DEFAULT_HTTPS_PORT, 0);
        if (!*connection) return NULL;
        DWORD status;
        HINTERNET request = open_get(*connection, path, &status);
        if (request && status == 200) return request;
        wchar_t location[4096];
        DWORD length = sizeof(location);
        BOOL redirect = request && (status == 301 || status == 302 || status == 307 || status == 308)
            && WinHttpQueryHeaders(request, WINHTTP_QUERY_LOCATION, WINHTTP_HEADER_NAME_BY_INDEX,
                                   location, &length, WINHTTP_NO_HEADER_INDEX);
        if (request) WinHttpCloseHandle(request);
        WinHttpCloseHandle(*connection);
        *connection = NULL;
        const wchar_t prefix[] = L"https://release-assets.githubusercontent.com";
        size_t n = wcslen(prefix);
        if (!redirect || wcsncmp(location, prefix, n) || location[n] != L'/') return NULL;
        wcscpy(host, L"release-assets.githubusercontent.com");
        wcscpy(path, location + n);
    }
    return NULL;
}

static BOOL save_asset(HINTERNET session, const struct release *release, BOOL manual,
                       wchar_t *filename, KoggProgressDialog *progress)
{
    wchar_t temp[MAX_PATH];
    DWORD length = GetTempPathW(MAX_PATH, temp);
    unsigned long long nonce;
    if (!length || length >= MAX_PATH - 40 ||
        BCryptGenRandom(NULL, (BYTE *)&nonce, sizeof(nonce), BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0) return FALSE;
    swprintf(filename, MAX_PATH, L"%lsKOGG-%016llx.%ls", temp, nonce, manual ? L"zip" : L"exe");
    HANDLE file = CreateFileW(filename, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (file == INVALID_HANDLE_VALUE) return FALSE;
    HINTERNET connection = NULL, request = asset_request(session, release, manual, &connection);
    BCRYPT_ALG_HANDLE algorithm = NULL;
    BCRYPT_HASH_HANDLE hash = NULL;
    BOOL ok = request && BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA256_ALGORITHM, NULL, 0) == 0
        && BCryptCreateHash(algorithm, &hash, NULL, 0, NULL, 0, 0) == 0;
    DWORD total = 0;
    BYTE buffer[65536], digest[32];
    while (ok) {
        DWORD got, written;
        if ((progress && progress->lpVtbl->HasUserCancelled(progress))
            || !WinHttpReadData(request, buffer, sizeof(buffer), &got)) {
            ok = FALSE;
            break;
        }
        if (!got) break;
        ok = got <= release->bytes - total && WriteFile(file, buffer, got, &written, NULL)
            && written == got && BCryptHashData(hash, buffer, got, 0) == 0;
        if (!ok) break;
        total += got;
        if (progress) progress->lpVtbl->SetProgress(progress, total, release->bytes);
    }
    ok = ok && total == release->bytes && BCryptFinishHash(hash, digest, sizeof(digest), 0) == 0
        && memcmp(digest, release->sha256, sizeof(digest)) == 0 && FlushFileBuffers(file);
    CloseHandle(file);
    if (!ok) DeleteFileW(filename);
    if (hash) BCryptDestroyHash(hash);
    if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0);
    if (request) WinHttpCloseHandle(request);
    if (connection) WinHttpCloseHandle(connection);
    return ok;
}

static void install_update(HINTERNET session, const struct release *release, BOOL manual)
{
    wchar_t message[400];
    swprintf(message, 400, TITLE L" %hs is available. Download and verify the update now?%ls",
             release->version,
#ifdef KOGG_CONNECT
             manual ? L"\n\nClose OBS before replacing the plugin from the ZIP." :
                      L"\n\nSetup can start after you close OBS."
#else
             L"\n\nChoose No to continue presenting. Check again from the clock area icon."
#endif
    );
    if (MessageBoxW(NULL, message, TITLE, MB_YESNO | MB_DEFBUTTON2 | MB_ICONINFORMATION | MB_SETFOREGROUND) != IDYES)
        return;
    HRESULT com = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    KoggProgressDialog *progress = NULL;
    if (SUCCEEDED(com) && SUCCEEDED(CoCreateInstance(&CLSID_ProgressDialog, NULL, CLSCTX_INPROC_SERVER,
                                                      &IID_IProgressDialog, (void **)&progress))) {
        progress->lpVtbl->SetTitle(progress, TITLE);
        progress->lpVtbl->SetLine(progress, 1, L"Downloading and verifying the update", FALSE, NULL);
        progress->lpVtbl->StartProgressDialog(progress, NULL, NULL, PROGDLG_AUTOTIME, NULL);
    }
    WinHttpSetTimeouts(session, 4000, 6000, 12000, 16000);
    wchar_t filename[MAX_PATH];
    BOOL saved = save_asset(session, release, manual, filename, progress);
    BOOL canceled = progress && progress->lpVtbl->HasUserCancelled(progress);
    if (progress) {
        progress->lpVtbl->StopProgressDialog(progress);
        progress->lpVtbl->Release(progress);
    }
    if (SUCCEEDED(com)) CoUninitialize();
    if (!saved) {
        if (!canceled) MessageBoxW(NULL, L"The download could not be verified. Reopen " TITLE L" to try again.",
                                   TITLE, MB_OK | MB_ICONWARNING);
        return;
    }
#ifdef KOGG_CONNECT
    const wchar_t *arguments = manual ? NULL : L"/wait-obs";
#else
    for (;;) {
        HANDLE running = OpenMutexW(SYNCHRONIZE, FALSE, L"Local\\KOGGPresenterDesktop8768");
        if (!running) break;
        CloseHandle(running);
        if (MessageBoxW(NULL, L"Update ready. Finish your service, close the windows, then right-click the KOGG icon next to the clock and choose Quit KOGG Presenter. Click Retry to install.",
                        TITLE, MB_RETRYCANCEL | MB_ICONINFORMATION) != IDRETRY) return;
    }
    const wchar_t *arguments = NULL;
#endif
    if ((INT_PTR)ShellExecuteW(NULL, L"open", filename, arguments, NULL, SW_SHOWNORMAL) <= 32)
        MessageBoxW(NULL, L"Windows could not open the downloaded update.", TITLE, MB_OK | MB_ICONWARNING);
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR args, int show)
{
    (void)instance; (void)previous; (void)show;
    BOOL check = !wcscmp(args, L"--check") || !wcscmp(args, L"--check --manual");
    BOOL notify = !wcscmp(args, L"--notify") || !wcscmp(args, L"--notify --manual");
    BOOL manual = !wcscmp(args, L"--check --manual") || !wcscmp(args, L"--install --manual") || !wcscmp(args, L"--notify --manual");
    HANDLE single = NULL;
    if (!check) {
        single = CreateMutexW(NULL, TRUE, UPDATE_MUTEX);
        if (!single || GetLastError() == ERROR_ALREADY_EXISTS) {
            if (single) CloseHandle(single);
            return 0;
        }
    }
    HINTERNET session = WinHttpOpen(L"KOGG Windows Updater", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, NULL, NULL, 0);
    if (session) {
        DWORD attempts = 1;
        WinHttpSetOption(session, WINHTTP_OPTION_CONNECT_RETRIES, &attempts, sizeof(attempts));
        WinHttpSetTimeouts(session, 2500, 3000, 4000, 4000);
    }
    struct release release;
    int result = session ? available(session, manual, &release, read_feed) : UNAVAILABLE;
    if (session && result == NEW_RELEASE) WinHttpSetTimeouts(session, 5000, 8000, 15000, 30000);
    if (!check && result == NEW_RELEASE) install_update(session, &release, manual);
    else if (!check && !notify && result == CURRENT)
        MessageBoxW(NULL, TITLE L" is up to date.", TITLE, MB_OK | MB_ICONINFORMATION);
    else if (!check && !notify && result == UNAVAILABLE &&
             MessageBoxW(NULL, L"Both update checks failed. Open KOGG releases on GitHub?",
                         TITLE, MB_YESNO | MB_DEFBUTTON2 | MB_ICONWARNING) == IDYES)
        ShellExecuteW(NULL, L"open", L"https://github.com/ukeme02/kogg-presenter/releases", NULL, NULL, SW_SHOWNORMAL);
    if (session) WinHttpCloseHandle(session);
    if (single) CloseHandle(single);
    return check ? result : 0;
}
