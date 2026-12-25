import { chromium } from 'playwright-core';
/** Uses the installed Chrome with the real GPU. */
export const launchChrome = (o = {}) => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], ...o });
