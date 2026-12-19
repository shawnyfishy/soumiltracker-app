// The build packs data/*.csv into the Vercel function as text.
declare module '*.csv' {
  const text: string;
  export default text;
}
