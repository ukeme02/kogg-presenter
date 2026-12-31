#undef NDEBUG
#include <assert.h>
#include "update.c"

static int calls, primary, secondary;
static int simulate(HINTERNET session, const wchar_t *host, const wchar_t *path, struct release *release)
{
    (void)session;
    (void)release;
    int mirror = calls++;
    assert(mirror <= 1);
    assert(!wcscmp(host, mirror ? FEED_MIRROR : KOGG_SITE));
    const wchar_t *base = mirror ? FEED_ROOT : L"/downloads/windows-updates/";
    assert(!wcsncmp(path, base, wcslen(base)));
#ifdef KOGG_CONNECT
    assert(!wcscmp(path + wcslen(base), L"connect-manual.txt"));
#else
    assert(!wcscmp(path + wcslen(base), L"presenter.txt"));
#endif
    return mirror ? secondary : primary;
}

int main(void)
{
    const char checksum[] = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd23";
    char feed[256];
    struct release release;
    primary = CURRENT; secondary = NEW_RELEASE;
    assert(available(NULL, TRUE, &release, simulate) == CURRENT && calls == 1);
    calls = 0; primary = UNAVAILABLE;
    assert(available(NULL, TRUE, &release, simulate) == NEW_RELEASE && calls == 2);
    calls = 0; secondary = UNAVAILABLE;
    assert(available(NULL, TRUE, &release, simulate) == UNAVAILABLE && calls == 2);
    assert(newer("0.1.10-preview", "0.1.9-preview"));
    assert(!newer("0.2.0-preview", "0.2.0-preview"));
    assert(!newer("0.1.9-preview", "0.1.10-preview"));
    assert(!newer("0.3.0", "0.2.0-preview"));
    snprintf(feed, sizeof(feed), "99.0.0-preview\n230000\n%s\n", checksum);
    assert(check_manifest(feed, &release) == NEW_RELEASE);
    assert(release.bytes == 230000 && release.sha256[0] == 1 && release.sha256[31] == 0x23);
    snprintf(feed, sizeof(feed), "99.0.0-preview\n536870913\n%s\n", checksum);
    assert(!parse_manifest(feed, &release));
    snprintf(feed, sizeof(feed), "99.0.0-preview\n230000\n%s\nhttps://unexpected.example/\n", checksum);
    assert(!parse_manifest(feed, &release));
    snprintf(feed, sizeof(feed), "%s\n230000\n%s\n", KOGG_RELEASE, checksum);
    assert(check_manifest(feed, &release) == CURRENT);
    assert(check_manifest("bad feed", &release) == UNAVAILABLE);
    puts("PASS: updater accepts a verified feed format and distinguishes current and malformed releases");
    return 0;
}
