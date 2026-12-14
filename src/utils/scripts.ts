export const DisableZoomScript = `
  (function () {
    var content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';

    function enforceZoomLock() {
      var viewport = document.querySelector('meta[name="viewport"]');
      if (viewport) {
        if (viewport.getAttribute('content') !== content) {
          viewport.setAttribute('content', content);
        }
      } else {
        viewport = document.createElement('meta');
        viewport.name = 'viewport';
        viewport.content = content;
        (document.head || document.documentElement).appendChild(viewport);
      }

      if (document.documentElement.style.zoom !== '1') {
        document.documentElement.style.zoom = '1';
      }
    }

    enforceZoomLock();
    document.documentElement.style.touchAction = 'pan-x pan-y';

    new MutationObserver(enforceZoomLock).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['content', 'style', 'name'],
    });
    window.addEventListener('resize', enforceZoomLock);
    window.addEventListener('orientationchange', enforceZoomLock);

    document.addEventListener('gesturestart', function (event) {
      event.preventDefault();
    }, { passive: false });

    document.addEventListener('gesturechange', function (event) {
      event.preventDefault();
    }, { passive: false });

    document.addEventListener('gestureend', function (event) {
      event.preventDefault();
    }, { passive: false });

    document.addEventListener('touchmove', function (event) {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    }, { passive: false });

    var lastTouchEnd = 0;
    document.addEventListener('touchend', function (event) {
      var now = Date.now();
      if (now - lastTouchEnd <= 300) {
        event.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });
  })();
  true;
`;
