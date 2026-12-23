const { withPodfile } = require('expo/config-plugins');

/** Gets ONNX Runtime from the place named in pods/onnxruntime-c.podspec. */
module.exports = (config) =>
  withPodfile(config, (podfile) => {
    const line = "  pod 'onnxruntime-c', :podspec => '../pods/onnxruntime-c.podspec'";
    const { contents } = podfile.modResults;
    if (contents.includes(line)) return podfile;
    const changed = contents.replace(/^target .+ do$/m, (target) => `${target}\n${line}`);
    if (changed === contents) throw new Error('The Podfile has no target to add ONNX Runtime to.');
    podfile.modResults.contents = changed;
    return podfile;
  });
