#pragma once
#include <stdbool.h>
bool kogg_server_start(const char *root, const char *config, bool (*approve)(void));
void kogg_server_stop(void);
bool kogg_approval_pending(void);
bool kogg_pair_code(char *out, unsigned size);
void kogg_new_code(void);
void kogg_revoke(void);
void kogg_native_available(bool available);
bool kogg_live_session(char *url,unsigned size);
void kogg_dock_key(char *out,unsigned size);
void kogg_reader_key(char *out, unsigned size);
void kogg_reader_count(int delta);
void kogg_set_update_required(bool required);
#ifndef KOGG_PORT
#define KOGG_PORT 8767
#endif
