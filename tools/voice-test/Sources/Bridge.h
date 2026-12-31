#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <sys/resource.h>

#include "pokka.h"

/// Kokoro in ONNX Runtime, the way Listen runs it. Each call gives NULL or false when it went wrong,
/// and then `problem` says why.
typedef struct Kokoro Kokoro;
Kokoro *kokoro_open(const char *path, char problem[256]);
/// The sound is in `samples`. Give it to free().
bool kokoro_say(Kokoro *kokoro, const int64_t *numbers, size_t count, const float *style, float **samples,
                size_t *length, char problem[256]);
void kokoro_close(Kokoro *kokoro);

/// Seconds of processor time and joules this app has used, by the phone's own count. False when iOS
/// doesn't say.
bool work_so_far(double *seconds, double *joules);
