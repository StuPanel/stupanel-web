import path from "node:path";

const config = {
  plugins: [
    // optimize off: Tailwind's own minifier would turn bg-[#7D5CEF]/85 into a fixed lab() colour before the
    // theme step can see the code. Next still minifies the CSS afterwards.
    ["@tailwindcss/postcss", { optimize: false }],
    // Teal Glass theme: makes the fixed violet colour codes follow the studio's backdrop (see the file).
    // A full path, because the build tool does not find "./file" from here.
    [path.join(process.cwd(), "postcss-sp-theme.cjs"), {}],
  ],
};

export default config;
