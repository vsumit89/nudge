/** The build turns a stylesheet import into its text. */
declare module '*.css' {
  const text: string;
  export default text;
}
