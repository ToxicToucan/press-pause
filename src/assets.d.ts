/** Tells TypeScript that fonts, sounds and other files can be imported, and that each one is then a number. */
declare module '*.otf' {
  const asset: number;
  export default asset;
}

declare module '*.ttf' {
  const asset: number;
  export default asset;
}
