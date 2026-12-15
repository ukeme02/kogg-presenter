#ifndef KOGG_UPDATE_PROCESS_H
#define KOGG_UPDATE_PROCESS_H
#include <windows.h>
#include <wchar.h>

/* Checks stay bounded even if name resolution or a system proxy stalls. */
static DWORD kogg_run_updater(const wchar_t *path, const wchar_t *mode, DWORD timeout)
{
    if (!path || GetFileAttributesW(path) == INVALID_FILE_ATTRIBUTES) return 0;
    wchar_t command[4400];
    if (swprintf(command, 4400, L"\"%ls\" %ls", path, mode) < 0) return 0;
    STARTUPINFOW startup = {.cb = sizeof(startup)};
    PROCESS_INFORMATION child;
    if (!CreateProcessW(path, command, NULL, NULL, FALSE, 0, NULL, NULL, &startup, &child)) return 0;
    CloseHandle(child.hThread);
    DWORD result = 0;
    if (timeout) {
        if (WaitForSingleObject(child.hProcess, timeout) == WAIT_OBJECT_0)
            GetExitCodeProcess(child.hProcess, &result);
        else
            TerminateProcess(child.hProcess, 0); /* Only a read-only version check waits here. */
    }
    CloseHandle(child.hProcess);
    return result;
}
#endif
