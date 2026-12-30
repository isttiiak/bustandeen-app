// React Native's <Image> can read GIF and WebP on Android through two extra native libraries, and Expo's template turns both
// on. The app shows PNG and SVG only, so they are left out. A GIF or WebP in an <Image> would stay blank on Android: take
// this plugin out before adding one.
const { withGradleProperties } = require('expo/config-plugins');

const OFF = ['expo.gif.enabled', 'expo.webp.enabled', 'expo.webp.animated'];

function turnOff(properties) {
  return [
    ...properties.filter((p) => !(p.type === 'property' && OFF.includes(p.key))),
    ...OFF.map((key) => ({ type: 'property', key, value: 'false' })),
  ];
}

module.exports = function withoutImageDecoders(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = turnOff(mod.modResults);
    return mod;
  });
};
module.exports.turnOff = turnOff;
