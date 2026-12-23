import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'index-variation.html'));
});

app.use(express.static(__dirname, { dotfiles: 'ignore', index: false }));

app.listen(PORT, HOST, () => {
  console.log(`Creator Area server listening at http://${HOST}:${PORT}`);
});
