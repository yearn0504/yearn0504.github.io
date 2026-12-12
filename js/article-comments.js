async function mountComments() {
  const githubComments = document.querySelector('#post #post-comment');
  if (!githubComments || document.getElementById('article-waline')) return;

  const section = document.createElement('section');
  section.setAttribute('aria-labelledby', 'article-comments-heading');
  section.innerHTML = '<h2 id="article-comments-heading">免登录评论</h2>' +
    '<p role="status">正在加载评论…</p><div id="article-waline"></div>';
  githubComments.before(section);

  const client = 'https://cdn.jsdelivr.net/npm/@waline/client@3.16.3/dist/';
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = `${client}waline.css`;
  if (!document.querySelector('link[href="' + stylesheet.href + '"]')) document.head.append(stylesheet);

  const status = section.querySelector('[role="status"]');
  try {
    const { init } = await import(`${client}waline.js`);
    if (!section.isConnected) return;
    const path = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
    init({
      el: section.querySelector('#article-waline'),
      serverURL: 'https://sylvie-guestbook-waline.vercel.app',
      path,
      lang: 'zh-CN',
      locale: { nickError: '请填写昵称', placeholder: '写下你的评论' },
      meta: ['nick'],
      requiredMeta: ['nick'],
      login: 'disable',
      dark: 'html[data-theme="dark"]',
    });
    status.hidden = true;
  } catch (error) {
    status.textContent = '评论表单暂时无法加载，请刷新页面重试。';
    console.error(error);
  }
}

mountComments();
document.addEventListener('pjax:complete', mountComments);
