      // 줄 단위 3자 병합. 기준·최신·내 입력을 비교해 한쪽만 바꾼 줄은 그대로 살리고,
      // 같은 줄을 서로 다르게 고쳤을 때만 고르게 한다. 누가 썼는지는 추정하지 않는다.
      function mergeTokens(value){
        if(!value)return [];
        return String(value).replace(/\r\n?/g,'\n').split('\n').map(function(line){
          var m=line.match(/^\s*\[(물어봄|다음에)\]\s*/);
          return {mark:m?m[1]:'',body:line.slice(m?m[0].length:0).trim(),line:line.trim()};
        });
      }
      function lineOf(token){return (token.mark?'['+token.mark+'] ':'')+token.body;}
      function alignLines(base,side){
        var rows=[],i,j;
        for(i=base.length;i>=0;i--){rows[i]=[];for(j=side.length;j>=0;j--){
          rows[i][j]=i===base.length||j===side.length?0:base[i].body===side[j].body?rows[i+1][j+1]+1:Math.max(rows[i+1][j],rows[i][j+1]);
        }}
        var kept=[];i=j=0;
        while(i<base.length&&j<side.length){
          if(base[i].body===side[j].body){kept.push([i,j]);i++;j++;}
          else if(rows[i+1][j]>=rows[i][j+1])i++;else j++;
        }
        return kept;
      }
      function lineLikeness(a,b){
        function pairs(value){var chars=Array.from(value.replace(/\s/g,'')),out=[];for(var k=0;k<chars.length-1;k++)out.push(chars[k]+chars[k+1]);return out.length?out:chars;}
        var left=pairs(a),right=pairs(b),pool=right.slice(),hit=0;
        left.forEach(function(p){var at=pool.indexOf(p);if(at>=0){pool.splice(at,1);hit++;}});
        return left.length+right.length?2*hit/(left.length+right.length):0;
      }
      // 기준 줄마다 유지·수정·삭제를 정하고, 새 줄은 바로 앞 기준 줄 뒤에 둔다.
      function sideChanges(base,side){
        var result={line:[],added:[[]]};
        base.forEach(function(){result.line.push(null);result.added.push([]);});
        var kept=alignLines(base,side).concat([[base.length,side.length]]),b=0,s=0;
        kept.forEach(function(pair){
          var gone=[],fresh=[],k;
          for(k=b;k<pair[0];k++)gone.push(k);
          for(k=s;k<pair[1];k++)fresh.push(k);
          fresh.forEach(function(at){
            var best=-1,score=.45,token=side[at];
            if(token.body)gone.forEach(function(g){
              if(result.line[g]||!base[g].body)return;
              var like=lineLikeness(base[g].body,token.body);if(like>score){score=like;best=g;}
            });
            if(best>=0){result.line[best]=token;result.slot=best+1;}
            else result.added[Math.max(b,result.slot||0)].push(token);
          });
          if(pair[0]<base.length)result.line[pair[0]]=side[pair[1]];
          b=pair[0]+1;s=pair[1]+1;result.slot=b;
        });
        return result;
      }
      function mergeMark(base,latest,mine){
        if(latest===mine||mine===base)return latest;
        return latest===base?mine:'물어봄';
      }
      // 반환: parts는 확정된 줄(문자열) 또는 고를 줄 {latest,mine}. null은 그쪽에서 지운 줄이다.
      function mergeLines(baseText,latestText,mineText){
        var base=mergeTokens(baseText),latest=sideChanges(base,mergeTokens(latestText)),mine=sideChanges(base,mergeTokens(mineText)),parts=[];
        function addNew(slot){
          var theirs=latest.added[slot],pool=theirs.map(function(t){return t.body;});
          theirs.forEach(function(t){parts.push(lineOf(t));});
          mine.added[slot].forEach(function(t){
            // 둘이 같은 질문을 따로 적었으면 한 번만 남긴다. 한 사람이 일부러 두 번 적은 줄은 그대로 둔다.
            var at=pool.indexOf(t.body);
            if(at>=0){pool.splice(at,1);if(t.mark){var same=parts.lastIndexOf(t.body);if(same>=0)parts[same]=lineOf(t);}return;}
            parts.push(lineOf(t));
          });
        }
        addNew(0);
        base.forEach(function(old,i){
          var a=latest.line[i],b=mine.line[i];
          var touchedA=!a||a.body!==old.body||a.mark!==old.mark,touchedB=!b||b.body!==old.body||b.mark!==old.mark;
          if(a&&b){
            var mark=mergeMark(old.mark,a.mark,b.mark);
            if(a.body===b.body||b.body===old.body)parts.push(lineOf({mark:mark,body:a.body}));
            else if(a.body===old.body)parts.push(lineOf({mark:mark,body:b.body}));
            else parts.push({latest:lineOf({mark:mark,body:a.body}),mine:lineOf({mark:mark,body:b.body})});
          }else if(a||b){
            // 한쪽이 지운 줄은 다른 쪽이 그대로 두었을 때만 지운다.
            if(a?touchedA:touchedB)parts.push({latest:a?lineOf(a):null,mine:b?lineOf(b):null});
          }
          addNew(i+1);
        });
        return parts;
      }
      function mergedText(parts,choice){
        var lines=[];
        parts.forEach(function(part,i){
          if(typeof part==='string'){lines.push(part);return;}
          var pick=choice&&choice[i]||'both';
          if(pick!=='mine'&&part.latest!==null)lines.push(part.latest);
          if(pick!=='latest'&&part.mine!==null)lines.push(part.mine);
        });
        return lines.join('\n');
      }
