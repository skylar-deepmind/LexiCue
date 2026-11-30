export const stories = [
  { name: 'A Walk by the Sea.pdf', lines: [
    ['I finally made time for a walk by the sea.', '我终于抽出时间去海边散步。'],
    ['The harbor was quiet, and a light rain softened the colors of the boats.', '港口很安静，细雨让船只的色彩柔和了下来。'],
    ['At the end of the pier, I put my phone away and listened to the tide.', '走到码头尽头，我收起手机，听着潮水。'],
    ['For a few minutes, nothing needed my attention.', '有那么几分钟，什么都不用我操心。'],
    ['On the way home, the streets felt a little wider than before.', '回家路上，街道似乎比以前宽了一些。'],
    ['The sea was calm when I turned back.', '我回头时，海面已经平静了下来。'],
  ] },
  { name: 'A Call Before Dinner.txt', lines: [
    ['It was nearly dark when she got home.', '她到家时天快黑了。'],
    ['She made time to call her sister.', '她抽出时间给妹妹打了电话。'],
    ['They talked until dinner was ready.', '她们一直聊到晚饭做好。'],
    ['For a moment the busy day felt far away.', '有一瞬间，忙碌的一天仿佛已经很远。'],
  ] },
  { name: 'Evening Ferries.txt', lines: [
    ['The evening ferries left the harbor one by one.', '晚班渡轮一艘艘驶离港口。'],
    ['We arrived just in time for the last ferry.', '我们正好赶上最后一班渡轮。'],
  ] },
];
const definition = '时间；可以用来做某件事的一段时间。';
export const time = [
  {pos:'noun',us:'taɪm',uk:'taɪm',senses:[
    {en:'A period available for doing something.',zh:definition,example:stories[0].lines[0][0],translation:stories[0].lines[0][1],patterns:[['make time for something','抽出时间做某事'],['spend time doing something','花时间做某事']]},
    {en:'The time shown on a clock.',zh:'时刻；钟表所显示的时间。',patterns:[['tell the time','看钟表辨认时间']]},
    {en:'A particular occasion.',zh:'某件事发生的一次。',patterns:[['for the first time','第一次']]},
  ]},
  {pos:'verb',us:'taɪm',uk:'taɪm',senses:[
    {en:'To measure how long something takes.',zh:'计时；测量某件事花了多长时间。',patterns:[['time a race','给比赛计时']]},
    {en:'To choose when something happens.',zh:'选择时机；安排某事发生的时间。',patterns:[['time it well','选好时机']]},
  ]},
];
export const coverIds = {'A Walk by the Sea':'16339','A Call Before Dinner':'16462','Evening Ferries':'16398'};

export const favorites = [
  [0, 0, 'time', definition],
  [0, 1, 'quiet', '安静的'],
  [0, 1, 'light', '轻柔的；微弱的'],
  [0, 4, 'streets', '街道'],
  [1, 0, 'dark', '黑暗的'],
  [2, 0, 'harbor', '港口'],
];
