declare const __APP_VERSION__: string;
export const mobileVersion: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
