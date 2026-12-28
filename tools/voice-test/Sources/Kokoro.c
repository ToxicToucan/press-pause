#include <dlfcn.h>
#include <mach/mach_time.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "onnxruntime_c_api.h"

#include "Bridge.h"

struct Kokoro {
  const OrtApi *api;
  OrtEnv *env;
  OrtSession *session;
  OrtMemoryInfo *memory;
  char *names[4];
};

static bool went_well(const OrtApi *api, OrtStatus *status, char problem[256]) {
  if (!status) return true;
  snprintf(problem, 256, "%s", api->GetErrorMessage(status));
  api->ReleaseStatus(status);
  return false;
}

void kokoro_close(Kokoro *kokoro) {
  if (!kokoro) return;
  const OrtApi *api = kokoro->api;
  for (int i = 0; i < 4; i++) free(kokoro->names[i]);
  if (kokoro->memory) api->ReleaseMemoryInfo(kokoro->memory);
  if (kokoro->session) api->ReleaseSession(kokoro->session);
  if (kokoro->env) api->ReleaseEnv(kokoro->env);
  free(kokoro);
}

/// Three things go in, in the order of the file: the numbers, the style and the speed. One comes out.
static bool read_names(Kokoro *kokoro, char problem[256]) {
  const OrtApi *api = kokoro->api;
  OrtAllocator *allocator;
  if (!went_well(api, api->GetAllocatorWithDefaultOptions(&allocator), problem)) return false;
  for (int i = 0; i < 4; i++) {
    char *name;
    OrtStatus *status = i < 3 ? api->SessionGetInputName(kokoro->session, i, allocator, &name)
                              : api->SessionGetOutputName(kokoro->session, 0, allocator, &name);
    if (!went_well(api, status, problem)) return false;
    kokoro->names[i] = strdup(name);
    if (!went_well(api, api->AllocatorFree(allocator, name), problem)) return false;
  }
  return true;
}

Kokoro *kokoro_open(const char *path, char problem[256]) {
  const OrtApi *api = OrtGetApiBase()->GetApi(ORT_API_VERSION);
  Kokoro *kokoro = calloc(1, sizeof(Kokoro));
  kokoro->api = api;
  OrtSessionOptions *options = NULL;
  bool isOpen = went_well(api, api->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "kokoro", &kokoro->env), problem) &&
                went_well(api, api->CreateSessionOptions(&options), problem) &&
                went_well(api, api->SetSessionGraphOptimizationLevel(options, ORT_ENABLE_ALL), problem) &&
                went_well(api, api->CreateSession(kokoro->env, path, options, &kokoro->session), problem) &&
                went_well(api, api->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &kokoro->memory), problem) &&
                read_names(kokoro, problem);
  if (options) api->ReleaseSessionOptions(options);
  if (isOpen) return kokoro;
  kokoro_close(kokoro);
  return NULL;
}

bool kokoro_say(Kokoro *kokoro, const int64_t *numbers, size_t count, const float *style, float **samples,
                size_t *length, char problem[256]) {
  const OrtApi *api = kokoro->api;
  const int64_t numbersShape[] = {1, (int64_t)count}, styleShape[] = {1, 256}, speedShape[] = {1};
  float speed = 1;
  OrtValue *in[3] = {NULL, NULL, NULL}, *out = NULL;
  OrtTensorTypeAndShapeInfo *shape = NULL;
  float *sound;
  bool isSaid =
      went_well(api, api->CreateTensorWithDataAsOrtValue(kokoro->memory, (void *)numbers, count * sizeof(int64_t),
                                                         numbersShape, 2, ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64, &in[0]), problem) &&
      went_well(api, api->CreateTensorWithDataAsOrtValue(kokoro->memory, (void *)style, 256 * sizeof(float), styleShape,
                                                         2, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &in[1]), problem) &&
      went_well(api, api->CreateTensorWithDataAsOrtValue(kokoro->memory, &speed, sizeof(float), speedShape, 1,
                                                         ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &in[2]), problem) &&
      went_well(api, api->Run(kokoro->session, NULL, (const char *const *)kokoro->names, (const OrtValue *const *)in, 3,
                              (const char *const *)&kokoro->names[3], 1, &out), problem) &&
      went_well(api, api->GetTensorTypeAndShape(out, &shape), problem) &&
      went_well(api, api->GetTensorShapeElementCount(shape, length), problem) &&
      went_well(api, api->GetTensorMutableData(out, (void **)&sound), problem);
  if (isSaid) {
    *samples = malloc(*length * sizeof(float));
    memcpy(*samples, sound, *length * sizeof(float));
  }
  if (shape) api->ReleaseTensorTypeAndShapeInfo(shape);
  if (out) api->ReleaseValue(out);
  for (int i = 0; i < 3; i++)
    if (in[i]) api->ReleaseValue(in[i]);
  return isSaid;
}

bool work_so_far(double *seconds, double *joules) {
  // iOS has it but doesn't list it, so it is looked up. Fine for a test, not for the App Store.
  int (*ask)(int, int, rusage_info_t *) = dlsym(RTLD_DEFAULT, "proc_pid_rusage");
  struct rusage_info_v6 used = {0};
  if (!ask || ask(getpid(), RUSAGE_INFO_V6, (rusage_info_t *)&used) != 0) return false;
  mach_timebase_info_data_t base;
  mach_timebase_info(&base);
  *seconds = (double)(used.ri_user_time + used.ri_system_time) * base.numer / base.denom / 1e9;
  *joules = (double)used.ri_energy_nj / 1e9;
  return true;
}
