      // Only complete post tokens get art. Backups, edits and retries keep the source text.
      function postStickerText(value){
        var s=String(value||'');
        return s.includes('\u2063[')?stickerText(s,true):s;
      }
      function postStickerMarkup(post,query){
        return String(post.body||'').includes('\u2063[')?stickerMarkup(post,query,true):searchHighlightedHtml(post.body,query);
      }
