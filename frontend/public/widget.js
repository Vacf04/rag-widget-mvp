(function () {
  var script = document.currentScript;
  if (!script) return;

  var publicKey = script.getAttribute('data-tenant-key');
  if (!publicKey) return;

  var baseUrl = new URL(script.src).origin;
  var isOpen = false;

  var container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '2147483647';

  var iframe = document.createElement('iframe');
  iframe.src = baseUrl + '/embed/' + encodeURIComponent(publicKey);
  iframe.title = 'Chat de Suporte';
  iframe.style.display = 'none';
  iframe.style.width = '380px';
  iframe.style.height = '540px';
  iframe.style.maxWidth = 'calc(100vw - 32px)';
  iframe.style.maxHeight = 'calc(100vh - 96px)';
  iframe.style.border = '1px solid #e2e8f0';
  iframe.style.borderRadius = '12px';
  iframe.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.15)';
  iframe.style.marginBottom = '12px';
  iframe.style.background = '#ffffff';

  var button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Ajuda';
  button.style.padding = '12px 18px';
  button.style.borderRadius = '9999px';
  button.style.border = 'none';
  button.style.background = '#22c55e';
  button.style.color = '#ffffff';
  button.style.cursor = 'pointer';
  button.style.fontFamily = 'sans-serif';
  button.style.fontSize = '14px';
  button.style.fontWeight = '600';
  button.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.18)';

  button.addEventListener('click', function () {
    isOpen = !isOpen;
    iframe.style.display = isOpen ? 'block' : 'none';
  });

  window.addEventListener('message', function (event) {
    if (event.origin !== baseUrl) return;
    if (!event.data || event.data.type !== 'rag-widget:close') return;

    isOpen = false;
    iframe.style.display = 'none';
  });

  container.appendChild(iframe);
  container.appendChild(button);
  document.body.appendChild(container);
})();
