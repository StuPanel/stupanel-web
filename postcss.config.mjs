import path from "node:path";

const config = {
  plugins: [
    "@tailwindcss/postcss",
    // Teal Glass theme: makes the fixed violet colour codes follow the studio's backdrop (see the file).
    // A full path, because the build tool does not find "./file" from here.
    [path.join(process.cwd(), "postcss-sp-theme.cjs"), {}],
  ],
};

export default config;
