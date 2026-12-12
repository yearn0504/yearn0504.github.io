'use strict';

const maxBytes = 33 * 1024 * 1024;
const byId = id => document.getElementById(id);

async function decryptPackage(bytes, password) {
  if (bytes.length < 52 || bytes.length > maxBytes || String.fromCharCode(...bytes.subarray(0, 4)) !== 'SYL1')
    throw new Error('无效的文章文件。');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({
    name: 'PBKDF2', salt: bytes.subarray(4, 20), iterations: 600000, hash: 'SHA-256'
  }, material, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.subarray(20, 32)}, key, bytes.subarray(32));
  } catch {
    throw new Error('打不开这篇文章，请核对密码。如果密码正确，请向朋友确认链接。');
  }
  const length = new DataView(plain).getUint32(0);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(plain, 4, length)));
  let offset = 4 + length;
  if (!Array.isArray(meta.files) || meta.files.length > 8) throw new Error('附件目录损坏。');
  const files = meta.files.map(file => {
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || offset + file.size > plain.byteLength)
      throw new Error('附件数据损坏。');
    const data = new Uint8Array(plain, offset, file.size);
    offset += file.size;
    return {...file, data};
  });
  if (offset !== plain.byteLength) throw new Error('文章数据损坏。');
  return {...meta, files};
}

const mediaTypes = new Map(Object.entries({
  jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', gif:'image/gif', webp:'image/webp', avif:'image/avif',
  mp3:'audio/mpeg', m4a:'audio/mp4', aac:'audio/aac', ogg:'audio/ogg', opus:'audio/ogg', wav:'audio/wav', flac:'audio/flac'
}));

function showArticle(post) {
  byId('title').textContent = post.title;
  const body = byId('body');
  body.textContent = '';
  byId('date').textContent = post.date;
  for (const file of post.files) {
    const type = mediaTypes.get(file.ext) || 'application/octet-stream';
    const url = URL.createObjectURL(new Blob([file.data], {type}));
    const figure = document.createElement('figure');
    if (type.startsWith('image/') || type.startsWith('audio/')) {
      const media = document.createElement(type.startsWith('image/') ? 'img' : 'audio');
      media.src = url;
      media.alt = file.name;
      media.controls = true;
      figure.append(media);
    }
    const download = document.createElement('a');
    download.href = url;
    download.download = file.name;
    download.textContent = file.name;
    figure.append(download);
    byId('files').append(figure);
  }
  const media = Array.from(byId('files').children);
  const parts = post.inlineMedia ? post.body.split(/(【附件[1-8]】)/g) : [post.body];
  parts.forEach((part, index) => {
    const file = index % 2 ? media[Number(part[3])-1] : null;
    if (!file) body.append(document.createTextNode(part));
    else body.append(file.parentNode === body ? file.cloneNode(true) : file);
  });
  byId('password').value = '';
  byId('gate').hidden = true;
  byId('article').hidden = false;
}

const id = new URLSearchParams(location.search).get('p') || '';
if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || !globalThis.crypto?.subtle) {
  byId('unlock').hidden = true;
  byId('status').textContent = id && !globalThis.crypto?.subtle
    ? '请用支持加密的浏览器通过 HTTPS 打开。' : '请打开朋友分享的完整文章链接。';
} else {
  let bytes;
  byId('unlock').addEventListener('submit', async event => {
    event.preventDefault();
    if (byId('open').disabled) return;
    byId('open').disabled = true;
    byId('status').textContent = '正在打开文章…';
    try {
      if (!bytes) {
        const response = await fetch('./data/' + id + '.bin', {cache:'no-store', credentials:'omit'});
        if (response.status === 404) throw new Error('暂时找不到文章。如果刚刚发布，请稍后再试。');
        if (!response.ok) throw new Error('下载失败，请稍后重试。');
        if (Number(response.headers.get('Content-Length')) > maxBytes) throw new Error('文章超过大小限制。');
        bytes = new Uint8Array(await response.arrayBuffer());
      }
      showArticle(await decryptPackage(bytes, byId('password').value));
    } catch (error) {
      byId('status').textContent = error instanceof TypeError ? '读取失败，请检查网络并重试。' : error.message;
    } finally {
      byId('open').disabled = false;
    }
  });
}
