declare module "*.html?raw" {
  const content: string;
  export default content;
}

declare module "*.woff2?inline" {
  const dataUri: string;
  export default dataUri;
}
