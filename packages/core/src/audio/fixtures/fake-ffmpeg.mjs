import fs from "node:fs";
const args = process.argv.slice(2);
const output = args[args.length - 1];
let input = "";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "-i" && args[i + 1]) input = args[i + 1];
}
if (output && !output.startsWith("-")) {
  const data = input && fs.existsSync(input) ? fs.readFileSync(input) : Buffer.from("pcm");
  fs.writeFileSync(output, data);
}
