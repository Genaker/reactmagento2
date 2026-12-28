/**
 * Compresses the answers of the PHP server and lets the browser keep the static files, as a real web server does.
 * Without it PageSpeed measures files that are four times bigger.
 *
 *   node proxy.mjs <port> <port of the PHP server>
 */
import http from 'node:http';
import zlib from 'node:zlib';

const [port, target] = process.argv.slice(2).map(Number);
const files = new Map();

http.createServer((request, response) => {
    const gzip = /gzip/.test(request.headers['accept-encoding'] || '');
    const isFile = request.method === 'GET' && /^\/(static|media)\//.test(request.url);
    if (isFile && gzip && files.has(request.url)) {
        const [headers, body] = files.get(request.url);
        response.writeHead(200, headers).end(body);
        return;
    }
    const upstream = http.request({
        host: '127.0.0.1', port: target, path: request.url, method: request.method,
        headers: { ...request.headers, 'accept-encoding': 'identity' },
    }, answer => {
        const headers = { ...answer.headers };
        delete headers.connection;
        if (isFile && answer.statusCode === 200) headers['cache-control'] = 'public, max-age=31536000';
        if (!gzip || !/text|javascript|json|svg/.test(headers['content-type'] || '')) {
            response.writeHead(answer.statusCode, headers);
            answer.pipe(response);
            return;
        }
        const parts = [];
        answer.on('data', part => parts.push(part)).on('end', () => {
            const body = zlib.gzipSync(Buffer.concat(parts));
            delete headers['transfer-encoding'];
            headers['content-length'] = body.length;
            headers['content-encoding'] = 'gzip';
            if (isFile && answer.statusCode === 200) files.set(request.url, [headers, body]);
            response.writeHead(answer.statusCode, headers).end(body);
        });
    });
    upstream.on('error', () => response.writeHead(502).end());
    request.pipe(upstream);
}).listen(port, '127.0.0.1');
