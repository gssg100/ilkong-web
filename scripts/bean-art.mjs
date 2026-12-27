// Original vector stickers. Only fixed artwork is compiled, never names or reaction data.
// Source coordinates use a 120-square canvas. Repeated outlines share the CSS dictionary.
const ink = '#56372c';
const group = (props, body) => '<g '+props+'>'+body+'</g>';
const shape = (path,fill='none',props='') => '<path d="'+path+'" fill="'+fill+'" '+props+'/>';
const oval = (x,y,w,h,color,props='stroke="none"') =>
  '<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+color+'" '+props+'/>';
const at = (x,y,scale,body,turn=0) => group('transform="translate('+x+' '+y+') rotate('+turn+') scale('+scale+')"',body);
const gloss = 'stroke="#fff9e6" stroke-width="3"';
const fine = 'stroke-width="2.4"';
const drop = shape('M0 -9C-2 -5 -8 0 -6 5C-4 11 6 10 6 3Q6 -1 0 -9Z','#89d8ee','stroke="#497e97" stroke-width="2.3"')+oval(-2,2,1.6,2.4,'white');
const heart = shape('M0 14C-5 11 -19 2 -16 -8C-14 -16 -5 -16 0 -10C6 -17 16 -15 16 -6Q16 4 0 14Z','#ff7181')+
  shape('M-13 0Q-4 8 12 -7Q15 -2 0 11Z','#e64a63','stroke="none"')+shape('M-11 -6Q-10 -10 -7 -9','none',gloss);
const star = shape('M0 -15Q2 -15 4 -6Q6 -2 12 -2Q17 0 10 2Q4 4 3 8Q0 21 -3 9Q-4 3 -12 1Q-17 -1 -10 -3Q-4 -4 -3 -9Q-2 -15 0 -15','#ffcf58',fine);
const double = shape('M-8 -5L-4 1M4 5L12 2','none','stroke="#de8043" stroke-width="4"');
const sprout = shape('M60 39Q62 28 51 21M59 28Q60 24 66 20','none','stroke-width="5"')+
  shape('M58 27C43 31 29 23 30 10C41 6 56 9 58 27Z','#b1dc64')+
  shape('M59 26Q59 6 85 4C90 18 79 30 59 26Z','#86c866')+
  shape('M42 17L50 22M67 21L76 14','none','stroke="#5a8b45" stroke-width="2.6"')+
  shape('M64 15L68 11','none','stroke="#d6f596" stroke-width="2.8"');
const daisy = shape('M59 34Q62 21 75 20','none','stroke-width="5"')+
  shape('M63 28Q65 14 87 19Q82 34 63 28','#99cf78')+
  at(55,21,1,shape('M-7 -10C-7 -22 8 -23 8 -11C21 -15 24 -1 14 3C22 12 11 21 2 13C-3 23 -17 17 -13 6C-25 4 -21 -10 -12 -9Z','#fffcef')+
  oval(0,0,7,7,'#ffc34d','stroke-width="2.6"')+oval(-2,-2,2,2,'#fff59b'),-13);
const mouth = shape('M53 72Q59 79 67 72','none');
const smile = shape('M38 65Q43 57 49 64M71 64Q77 57 82 65');
const gleam = x=>oval(x,64,7.7,9,ink)+oval(x-2.3,60,3,3,'#fff')+oval(x+3,66,1.8,1.8,'#fff')+
  shape('M'+(x-5)+' 69q4 4 10 0','none','stroke="#f7b786" stroke-width="1.9"');
const wide = shape('M50 70Q60 73 70 70C70 91 50 91 50 70Z','#963f3e')+shape('M54 79Q60 75 66 79Q60 88 54 79','#ff9481','stroke="none"');
const face = [
  shape('M37 62Q42 69 49 63M71 63Q77 69 83 62')+mouth,
  shape('M39 57L48 62L38 67M81 57L72 62L82 67')+wide+at(29,64,.83,drop,52)+at(91,64,.83,drop,-52),
  gleam(43)+gleam(77)+shape('M55 77Q60 72 65 77M37 51L43 49M77 49L83 51','none',fine)+at(35,74,.73,drop)+at(85,74,.73,drop),
  at(42,63,.51,heart,-10)+at(78,63,.51,heart,10)+shape('M53 73Q57 79 60 73Q63 79 67 73'),
  smile+mouth,
  shape('M36 54L47 58M84 54L73 58M43 64v3M77 64v3','none','stroke-width="4.7"')+wide
];
const accents = [
  at(16,43,.51,star,14)+at(101,23,.6,star,8),
  at(17,36,1,double,-12)+at(102,38,1,double,65),
  at(24,31,.45,star)+at(98,35,.49,star),
  at(98,29,.74,heart,17)+at(20,39,.51,heart,-18),
  at(99,30,.61,heart,13),
  at(20,33,.78,double)+at(97,32,.62,star)
];
const body = 'M60 33C82 30 96 45 99 64C111 83 99 101 80 103Q60 108 38 103C13 101 10 80 20 64C23 46 38 31 60 33Z';
function bean(flower,i,together=false) {
  const base=flower?'#ffceb9':'#fff0b7',rim=flower?'#ffa491':'#ffc66e';
  const limbs=(d)=>shape(d,base);
  const arms=[
    limbs('M33 91Q56 76 60 90Q61 99 39 99M87 91Q64 76 60 90Q59 99 81 99'),
    limbs('M25 85Q5 81 6 72Q8 63 22 74M95 85Q115 81 114 72Q112 63 98 74'),
    limbs('M28 95Q24 81 34 81Q42 81 41 95M92 95Q96 81 86 81Q78 81 79 95'),
    at(60,94,.95,heart)+limbs('M36 88Q51 84 51 94Q51 101 37 97M84 88Q69 84 69 94Q69 101 83 97'),
    limbs('M27 96Q0 87 6 74Q11 65 29 81M93 96Q120 87 114 74Q109 65 91 81'),
    limbs('M27 85Q9 87 6 65Q3 51 13 51Q20 51 20 61L24 66M93 85Q111 87 114 65Q117 51 107 51Q100 51 100 61L96 66')
  ];
  const cheek=x=>oval(x,74,10,6.4,flower?'#ff8d89':'#ffac86')+
    shape('M'+(x-2)+' 72l-2 4m8 -4l-2 4','none','stroke="#ffe1c9" stroke-width="1.8"');
  // In a duet the inside edges touch. Keep the faces clear and leave
  // the inside of the pose for the shared heart and joined paws.
  if(together&&i===4)arms[4]=limbs(flower?'M93 96Q120 87 114 74Q109 65 91 81':'M27 96Q0 87 6 74Q11 65 29 81');
  if(together===2&&i===3)arms[3]=limbs(flower?'M83 87Q68 88 71 96Q74 100 85 95':'M37 87Q52 88 49 96Q46 100 35 95');
  const side=flower?1:-1;
  const confetti=i===3||i===4?heart:i===1?double:star;
  const extra=together?at(60+side*39,35,.55,confetti,side*18):accents[i];
  return extra+oval(40,103,10,7,rim,'')+oval(80,103,10,7,rim,'')+
    shape(body,base)+shape('M19 81Q34 107 85 93Q97 88 101 78C102 111 20 111 19 81',rim,'stroke="none"')+
    shape('M31 55Q35 47 44 45','none','stroke="#fff9ee" stroke-width="5"')+oval(50,43,2,2,'#fff9ee')+
    (flower?daisy:sprout)+cheek(32)+cheek(88)+face[i]+arms[i];
}
function art(body){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" stroke="'+ink+'" stroke-width="3.9" stroke-linecap="round" stroke-linejoin="round" fill="none">'+body+'</svg>';
  return 'background-image:url("data:image/svg+xml,'+encodeURIComponent(svg).replaceAll('%20',' ')+'")';
}
export function beanStyles(){
  const rows=[];
  for(const flower of [false,true]){
    face.forEach((_,i)=>{
      const selector='.bean.'+(flower?'flower':'sprout')+i;
      rows.push(selector+'{'+art(bean(flower,i))+'}');
      rows.push('.bean-pair:not(.solo) '+selector+'{'+art(bean(flower,i,true))+'}');
    });
  }
  rows.push('.bean-pair.whole .bean.sprout3{'+art(bean(false,3,2))+'}');
  rows.push('.bean-pair.whole .bean.flower3{'+art(bean(true,3,2))+'}');
  const hold=shape('M15 82C46 84 64 67 86 65C107 63 111 90 92 97Q57 113 20 103','#fff0b7','stroke-width="7"');
  rows.push('.left-hug .sprout4::after{'+art(hold)+'}');
  rows.push('.right-hug .flower4::after{'+art(hold.replace('#fff0b7','#ffceb9'))+'}');
  for(const [name,picture] of [['love',heart],['shine',star]]){
    rows.push('.bean-pair.'+name+'::after{'+art(at(60,62,2.65,picture)+at(13,31,.75,star,-14)+at(106,20,.72,star,12))+'}');
  }
  rows.push('.bean-pair.whole::after{'+art(at(60,66,2.32,heart)+
    shape('M19 49C31 47 41 57 37 66C34 74 22 71 17 64Q13 58 19 49Z','#fff0b7','stroke-width="5"')+
    shape('M101 49C89 47 79 57 83 66C86 74 98 71 103 64Q107 58 101 49Z','#ffceb9','stroke-width="5"'))+'}');
  return rows.join('\n');
}

export { stickerStyles } from './sticker-art.mjs';
