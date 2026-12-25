export const lowPower = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('lo');
