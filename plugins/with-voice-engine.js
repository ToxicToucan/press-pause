const { withPodfile } = require('expo/config-plugins');

/** Gets the code that runs downloaded voices from the places named in pods/. */
module.exports = (config) =>
  withPodfile(config, (podfile) => {
    for (const pod of ['onnxruntime-c', 'PhononCore', 'PocketVoice', 'TTSKit']) {
      const line = `  pod '${pod}', :podspec => '../pods/${pod}.podspec'`;
      const { contents } = podfile.modResults;
      if (contents.includes(line)) continue;
      const changed = contents.replace(/^target .+ do$/m, (target) => `${target}\n${line}`);
      if (changed === contents) throw new Error(`The Podfile has no target to add ${pod} to.`);
      podfile.modResults.contents = changed;
    }
    return podfile;
  });
