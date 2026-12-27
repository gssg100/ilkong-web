// A single vector sheet, six columns. All symbols describe fixed artwork.
const ink='#54342d',melon='#fff0b5',pink='#ffcebc',cream='#fff3cf',sky='#a7dff1',mint='#95daba',lilac='#c8bbff',red='#ff7382',gold='#ffc252';
const fill=color=>' fill="'+color+'"';
const path=(d,c='none',props='')=>'<path d="'+d+'"'+fill(c)+' '+props+'/>';
const oval=(x,y,a,b,c,stroke='none')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'"'+fill(c)+' stroke="'+stroke+'"/>';
const dot=(x,y,r,c,stroke)=>oval(x,y,r,r,c,stroke);
const line=(d,c=ink,w=2.6)=>path(d,'none','stroke="'+c+'" stroke-width="'+w+'"');
const pos=(x,y,s,body,angle=0)=>'<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+s+')">'+body+'</g>';
const use=(id,x=0,y=0,s=1,angle=0)=>pos(x,y,s,'<use href="#'+id+'"/>',angle);
const heart=(x,y,s=1,angle=0)=>use('love',x,y,s,angle);
const star=(x,y,s=1)=>use('spark',x,y,s);
const defs=[];
const def=(name,art)=>defs.push('<g id="'+name+'">'+art+'</g>');

def('love',path('M0 13C-25 -2 -10 -18 0 -9C10 -18 25 -2 0 13Z',red)+line('M-9 -3q1 -4 4 -3','#fff3df',3));
def('spark',path('M0 -12Q1 -3 10 0Q2 2 0 12Q-2 2 -10 0Q-2 -2 0 -12',gold,'stroke-width="2.3"'));
def('moon',path('M3 -15C-24 -11 -12 25 12 10C-4 11 -6 -6 3 -15Z','#ffdd75')+dot(-6,4,2,'white'));
def('leaf',path('M60 39Q62 24 51 19M58 28L68 20')+path('M58 26C38 30 32 20 31 10Q52 6 58 26Z','#c2e574')+path('M59 26C58 12 71 5 86 6Q85 29 59 26Z','#86ce7b')+line('M42 16L49 20M68 19L76 14','#659550',2.7));
def('petal',path('M60 38Q60 24 75 22')+path('M62 29Q65 14 87 19Q81 36 62 29','#95d778')+path('M50 10C50 -1 65 0 65 11C78 7 83 21 72 24C81 38 65 40 59 34C53 45 40 39 44 29C28 27 33 10 43 13Z','#fffef2')+dot(57,23,7,gold,ink)+dot(55,21,2,'white'));
def('curl',path('M54 37C38 8 75 8 70 23C66 32 51 25 62 19','none','stroke-width="4"'));
def('openEye',oval(0,0,5.4,6.3,ink)+dot(-1.4,-2,2.2,'white'));
def('eyes',use('openEye',42,62)+use('openEye',78,62)+path('M54 68Q60 76 66 68'));
def('happy',path('M36 62Q42 54 48 62M72 62Q78 54 84 62')+path('M52 66Q60 69 68 66Q67 77 60 77Q53 77 52 66','#ea8072'));
def('sleep',path('M36 60Q42 67 48 60M72 60Q78 67 84 60')+oval(60,69,3,3.5,ink));
def('shy',path('M36 61Q42 67 48 61M72 61Q78 67 84 61M54 69Q60 75 66 69'));
def('puppy',use('openEye',42,63,1.45)+use('openEye',78,63,1.45)+path('M55 73Q60 68 65 73')+line('M37 51L44 49M76 49L83 51')+dot(46,66,1.7,'white')+dot(82,66,1.7,'white'));
def('cheeks',oval(32,72,10,6.2,'#ff9e87')+oval(88,72,10,6.2,'#ff9e87')+line('M30 70l-2 4m8 -4l-2 4M86 70l-2 4m8 -4l-2 4','#ffe7d7',1.7));
for(const [id,color,shade,crown] of [['s',melon,'#ffd26f','leaf'],['f',pink,'#ffa695','petal'],['b',cream,'#ffc59c','curl'],['bud',cream,'#ffc59c','']]){
  def(id,oval(40,103,10,7,shade,ink)+oval(80,103,10,7,shade,ink)+
    path('M60 31C83 30 96 45 100 64C113 84 99 103 79 104Q60 109 37 104C12 101 9 80 20 64C23 46 37 31 60 31Z',color)+
    path('M18 80Q42 107 86 92Q99 87 102 78C102 112 19 112 18 80',shade,'stroke="none"')+
    line('M31 54Q35 46 43 44','#fffef2',5)+dot(49,42,2,'white')+(crown?use(crown):'')+use('cheeks'));
  def(id+'p',path('M31 86C44 79 54 89 46 95Q41 99 32 95M89 86C76 79 66 89 74 95Q79 99 88 95',color));
}
def('blanket',path('M15 82Q47 71 102 82L106 102Q96 114 56 112Q18 114 12 103Z','#a8c9ff')+path('M18 90L12 93Q2 86 10 79Q49 67 107 78Q117 84 108 92Q51 82 18 90','#fff7df')+star(39,99,.61)+star(78,97,.6)+dot(58,103,3,'white'));
def('bunny',path('M28 39C4 7 31 -10 46 27Q61 22 73 27C82 -7 116 6 93 40L93 57H27Z','#fff7f3')+line('M30 19L37 30M90 19L83 30','#ffabb2',6));
def('milk',path('M-11 -12V-17Q-4 -20 -4 -25Q0 -32 4 -25Q4 -19 11 -17V-12','#ffe0ae')+path('M-13 -8H13L16 12Q17 22 10 23L-10 23Q-17 22 -16 12Z','#fffefa')+path('M-12 -6Q-20 -13 -12 -16H12Q19 -12 12 -6Z',sky)+line('M-10 1H-3M-10 7H-5M-9 13H-3','#609ec2',2.6));
const hand=(d,c)=>path(d,c);
function reply(id,i){
  const c=id==='s'?melon:pink,bean=use(id),paws=use(id+'p');
  if(i===0)return star(102,26,.95)+star(18,38,.7)+bean+use('eyes')+
    path('M32 81Q58 87 88 81L92 103Q65 114 28 103Z',mint)+line('M39 89L38 96M81 89L82 96','#438862')+heart(60,96,.64)+
    hand('M23 88Q6 84 6 65Q8 44 20 53Q24 56 20 68M93 86Q78 83 76 91Q75 100 89 96',c);
  if(i===1)return bean+use('sleep')+use('blanket')+use('moon',20,28,.84,-12)+
    line('M92 31h9l-8 10h10M100 12h12L101 25h12','#715d98',3.5)+star(8,56,.38);
  if(i===2)return bean+use('shy')+heart(99,24,.9,14)+star(21,39,.7)+
    path('M75 85C96 77 95 101 77 100',cream)+path('M40 82H80L78 99Q77 112 60 112Q43 112 42 99Z','#ff977c')+
    heart(60,97,.69)+paws+line('M82 75q6 -4 0 -9M90 76q5 -4 0 -9','#b1775b',2.5);
  if(i===3)return bean+use('shy')+heart(18,35,.7,-20)+heart(100,22,.8,15)+
    dot(41,80,7,'#dda46a',ink)+dot(79,80,7,'#dda46a',ink)+oval(60,94,22,18,'#f3bf81',ink)+
    dot(51,91,2.6,ink)+dot(69,91,2.6,ink)+oval(60,99,8,6,'#fff5d8')+dot(60,97,2.6,ink)+
    hand('M26 89Q47 85 46 100Q44 107 28 100M94 89Q73 85 74 100Q76 107 92 100',c);
  if(i===4)return path('M45 75L6 56L12 75L4 83L45 100Z','#ed6463')+pos(16,-1,.95,bean+
    path('M35 53L46 57M74 57L85 53M42 62V65M78 62V65')+path('M53 67H67Q60 83 53 67','#e97572')+
    path('M22 79Q59 89 99 79L93 93Q61 102 28 91Z','#fb6856')+star(60,91,.85)+
    hand('M87 90Q105 88 110 70Q110 53 100 59L95 67M35 94Q22 84 18 96Q16 105 30 105',c),7)+
    line('M6 36H23M4 45H16M10 105H24','#db8642',3.6)+star(108,29,.55);
  return bean+use('puppy')+heart(101,20,.96,12)+heart(17,32,.67,-20)+
    hand('M31 98Q6 96 4 80Q6 67 18 74L30 83M89 98Q114 96 116 80Q114 67 102 74L90 83',c);
}
const baby=use('b'),bPaws=use('bp'),smiling=use('happy'),curious=use('eyes'),napping=use('sleep');
const glitter=star(18,36,.65)+star(103,26,.85);
const sprinkles=line('M15 17l5 5M5 44l6 1M104 13l-3 6M109 48l6 -2','#e77b60',4)+star(34,19,.6)+star(88,24,.55);
const hood=use('bunny')+use('bud');
const crown=path('M38 37L32 10L50 21L60 5L72 21L90 10L82 37Q61 31 38 37',gold)+dot(60,25,4,red)+line('M43 30Q60 26 77 30','#ffec88');
const wave=hand('M27 88Q4 87 6 63Q10 52 18 60L23 70M93 88Q116 87 114 63Q110 52 102 60L97 70',cream);
const stages=[
  glitter+baby+use('shy')+heart(60,92,1.62)+bPaws+heart(98,45,.45),
  use('bud')+curious+use('leaf')+star(97,22,.65)+line('M12 85V32L6 39M12 32L19 40M12 58H18M12 70H17','#57885e',3.5)+bPaws,
  baby+smiling+path('M23 74L98 74L96 112H25Z','#fff7de')+path('M24 75L61 100L97 75','#ffbeac')+heart(60,96,.83)+bPaws+heart(101,32,.69,9),
  heart(21,29,.85,-15)+heart(96,17,.58,20)+oval(61,66,43,49,'#cbbeff',ink)+
    pos(12,1,.8,use('bud')+curious)+path('M17 63Q46 84 95 81C100 125 23 130 17 63Z',lilac)+
    path('M24 91Q50 72 105 60Q106 121 51 114Q32 110 24 91',sky)+heart(60,96,.81),
  baby+curious+star(103,28,.77)+heart(17,31,.6)+use('milk',61,91,1,-21)+bPaws,
  use('moon',24,21,1)+star(90,17,.64)+pos(12,7,.82,baby+napping,-2)+
    path('M20 111C-4 105 4 76 25 80C27 66 42 67 50 78C55 66 75 66 79 80C101 68 119 93 105 106Q92 120 20 111Z','#d8ebff')+
    heart(60,94,.7)+line('M95 33h12L96 46h13','#7366a2',3.3),
  sprinkles+baby+smiling+crown+
    path('M25 79H95V109Q61 116 25 109Z','#ffbc7a')+path('M24 80Q63 75 96 80V89Q86 95 78 86Q66 94 55 86Q43 94 34 86Q25 94 24 87Z','#fffaf3')+
    line('M42 97l5 -3v12M55 99a5 6 0 1 1 10 0a5 6 0 1 1 -10 0M71 99a5 6 0 1 1 10 0a5 6 0 1 1 -10 0',ink,3),
  glitter+hood+smiling+wave+path('M32 81Q60 87 88 81Q85 111 60 108Q35 111 32 81Z',mint)+heart(60,94,.71),
  line('M10 55Q12 32 33 23L24 22M33 23L30 32M75 109Q96 104 103 89L105 98M103 89L93 92','#9b70a1',3.5)+
    pos(96,4,.82,hood+curious+bPaws,72)+star(102,24,.61),
  sprinkles+baby+smiling+path('M36 37L60 8L84 37Q60 33 36 37',red)+line('M49 25L65 18M46 32L71 24','#ffe894',4)+dot(60,9,6,gold,ink)+
    path('M27 89L92 89L92 111H27Z','#ffb4bb')+path('M26 87Q60 81 94 87V95Q87 101 79 94Q67 102 59 94Q49 102 41 94Q33 102 26 95Z','#fffbeb')+
    path('M77 85V76H84V85',mint)+path('M80 74C71 72 80 61 80 61Q90 72 80 74','#ffad49','stroke-width="2"')+line('M56 102L61 99V108',ink,3),
  baby+smiling+sprinkles+
    hand('M28 95Q41 96 51 82C57 75 66 85 61 94Q53 106 37 106M89 95Q84 93 76 83Q72 80 68 88Q64 104 84 105',cream)+line('M14 51l-4 -7M100 41l6 -8','#df7d52',4),
  pos(15,4,.82,baby+curious+wave+path('M24 88Q59 78 94 86L90 104H26Z',sky),3)+
    path('M16 106Q16 88 37 88Q51 86 50 108Q28 121 16 106Z',red)+path('M66 98Q70 84 86 85Q108 85 106 98Q90 109 66 98Z',gold)+
    line('M19 105Q31 110 46 105M70 96Q88 101 102 96','white',3.4)+star(17,30,.83)+star(103,61,.72)
];

export function stickerStyles(){
  const tiles=[0,1,2,3,4,5];
  const cells=[...tiles.map(i=>reply('s',i)),...tiles.map(i=>reply('f',i)),...stages];
  const sheet='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480" stroke="'+ink+'" stroke-width="3.7" stroke-linejoin="round" stroke-linecap="round" fill="none"><defs>'+defs.join('')+'</defs>'+
    cells.map((body,i)=>pos(120*(i%6),120*Math.floor(i/6),1,body)).join('')+'</svg>';
  const url=encodeURIComponent(sheet).replaceAll('%20',' ').replaceAll('%3D','=');
  return '.bean.sprout,.bean.flower,.bean.baby{background-image:url("data:image/svg+xml,'+url+'");background-size:600% 400%}\n'+
    Array.from({length:18},(_,i)=>'.bean.sticker'+i+'{background-position:'+(i%6)*20+'% '+(i<6?'0':i<12?'66.666667%':'100%')+'}').join('\n')+
    '\n.bean.flower{background-position-y:33.333333%}';
}
