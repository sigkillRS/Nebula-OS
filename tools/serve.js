// Локальный сервер только для предпросмотра оболочки в обычном браузере.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon' };
const port = Number(process.env.PORT || 8123);

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    const target = path.join(root, urlPath === '/' ? '/src/index.html' : urlPath);
    if (!target.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(target, (error, data) => {
      if (error) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' });
      res.end(data);
    });
  })
  .listen(port, () => console.log(`NEBULA preview: http://localhost:${port}/src/index.html?skipboot=1`));
