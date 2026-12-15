#undef NDEBUG
#include <assert.h>
#include "update.c"

int main(void)
{
    const char checksum[] = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd23";
    char feed[256];
    struct release release;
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
