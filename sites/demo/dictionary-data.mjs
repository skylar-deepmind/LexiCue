import {sampleWords, sampleForms, samplePhrases} from './landing-dictionary.mjs';
import {time} from './landing-samples.mjs';

// Original concise English/Chinese teaching definitions and examples, CC0.
// This is a deliberately finite sample glossary, not a general-purpose dictionary.
const s=(en,zh,example,translation)=>({en,zh,...(example?{example,translation}:{})});
const g=(pos,us,uk,...senses)=>({pos,us,uk:uk||us,senses});
export const DEMO_WORDS={
 a:[g('article','ə','ə',s('Used before a singular countable noun that is not being identified as one particular thing.','一个；用于未特指的单数可数名词前。','A bird landed on the wall.','一只鸟落在墙上。'))],
 again:[g('adverb','əˈɡen','əˈɡen',s('One more time; on another occasion.','再一次；又。','Please read the sentence again.','请再读一次这句话。'))],
 and:[g('conjunction','ænd','ænd',s('Connects words or ideas that are included together.','和；并且；连接并列内容。'))],
 another:[g('determiner','əˈnʌðɚ','əˈnʌðə',s('One more, or a different one of the same kind.','又一个；另一个。','We can try another route.','我们可以试试另一条路线。'))],
 back:[g('adverb','bæk','bæk',s('To an earlier place, state, or time.','回到原处或先前的状态。','She brought the book back.','她把书带了回来。'))],
 be:[g('verb','biː','biː',s('Links a person or thing to a description, identity, or state.','是；处于某种状态；连接主语与其描述。','The room is quiet.','房间很安静。')),g('auxiliary','biː','biː',s('Helps form continuous verb phrases and passive sentences.','构成进行时或被动语态的助动词。','We are reading together.','我们正在一起阅读。'))],
 before:[g('preposition','bɪˈfɔːr','bɪˈfɔː',s('Earlier than a stated time or event.','在某一时间或事件之前。','We arrived before sunrise.','我们在日出前到达。'))],
 begin:[g('verb','bɪˈɡɪn','bɪˈɡɪn',s('To start doing something, or to start happening.','开始做；开始发生。','The lesson will begin soon.','课很快就要开始了。'))],
 beside:[g('preposition','bɪˈsaɪd','bɪˈsaɪd',s('At the side of; next to.','在……旁边。','There is a chair beside the desk.','书桌旁有一把椅子。'))],
 bring:[g('verb','brɪŋ','brɪŋ',s('To carry or cause something to come to a person, place, or situation.','带来；使来到某人、某处或某种情境。','Bring a notebook to the lesson.','上课时带一本笔记本。'))],
 can:[g('modal','kæn','kæn',s('Expresses an ability or the possibility of doing something.','能；可以；表示能力或可能性。','Small changes can help.','小改变也能有所帮助。'))],
 carry:[g('verb','ˈkæri','ˈkæri',s('To hold and move something from one place to another.','携带；搬运。'),s('To contain or communicate a meaning, message, or feeling.','包含、传达某种含义、信息或感情。','The same phrase can carry different meanings.','同一个表达可以承载不同的含义。'))],
 change:[g('noun','tʃeɪndʒ','tʃeɪndʒ',s('A difference that develops when something becomes different.','变化；改变。','We noticed a small change in the weather.','我们注意到天气有了一点变化。')),g('verb','tʃeɪndʒ','tʃeɪndʒ',s('To become different, or to make something different.','改变；使不同。'))],
 coat:[g('noun','koʊt','kəʊt',s('An outer piece of clothing worn over other clothes.','外套；大衣。','He took off his coat indoors.','他在室内脱下了外套。'))],
 curiosity:[g('noun','ˌkjʊriˈɑːsəti','ˌkjʊəriˈɒsəti',s('A strong wish to discover or understand something.','好奇心；想要发现或理解事物的愿望。','Curiosity led her to ask another question.','好奇心让她又问了一个问题。'))],
 dawn:[g('noun','dɔːn','dɔːn',s('The time at the beginning of the day when light first appears.','黎明；天光初现的时刻。','We left before dawn.','我们在黎明前离开。'))],
 enough:[g('determiner','ɪˈnʌf','ɪˈnʌf',s('As much or as many as is needed.','足够的；所需数量的。','We have enough time.','我们有足够的时间。')),g('pronoun','ɪˈnʌf','ɪˈnʌf',s('An amount or number that is sufficient.','足够的数量。','One sentence is enough.','一句话就够了。')),g('adverb','ɪˈnʌf','ɪˈnʌf',s('To the degree that is needed.','足够地；达到所需程度。','The room is warm enough.','房间够暖和了。'))],
 familiar:[g('adjective','fəˈmɪljɚ','fəˈmɪliə',s('Recognized or known because you have met or experienced it before.','熟悉的；因以前接触过而认识的。','Her voice sounded familiar.','她的声音听起来很熟悉。'))],
 for:[g('preposition','fɔːr','fɔː',s('Shows the intended person, use, or purpose of something.','给；为了；表示对象、用途或目的。','I left some space for your notes.','我给你的笔记留了一些空间。'))],
 good:[g('adjective','ɡʊd','ɡʊd',s('Suitable, helpful, or of a high standard.','好的；合适的；有帮助的。','This is a good time to begin.','现在是开始的好时机。'))],
 have:[g('verb','hæv','hæv',s('To possess, contain, or experience something.','有；拥有；经历。','We have a little time.','我们有一点时间。')),g('auxiliary','hæv','hæv',s('Combines with a past participle to form a perfect verb phrase.','与过去分词连用，构成完成时。','We have not planned the trip yet.','我们还没有规划这次旅行。'))],
 help:[g('verb','help','help',s('To make an activity easier or enable someone to do something.','帮助；使做某事更容易。','A clear example helps us understand.','清楚的例子帮助我们理解。'))],
 in:[g('preposition','ɪn','ɪn',s('Within a place, period, situation, or piece of text.','在……里面；在某个时期、情境或文本中。','The phrase appears in another story.','这个表达出现在另一个故事中。'))],
 lead:[g('verb','liːd','liːd',s('To guide someone or something in a particular direction.','带领；引导。'),s('To cause or result in something, especially with “to”.','导致；带来某种结果，常与 to 连用。','Small steps can lead to progress.','小小的行动可以带来进步。')),g('noun','led','led',s('A heavy, soft, grey metal.','铅；一种质重而柔软的灰色金属。'))],
 leave:[g('verb','liːv','liːv',s('To go away from a place or person.','离开。'),s('To allow something to remain, without using or taking all of it.','留下；留出。','Leave a little space between the words.','在单词之间留一点空隙。'))],
 little:[g('adjective','ˈlɪtəl','ˈlɪtəl',s('Small in size.','小的；体积不大的。')),g('determiner','ˈlɪtəl','ˈlɪtəl',s('A small amount; “a little” means some, while “little” can mean not much.','少量的；a little 表示有一点，little 可表示很少。','There is a little space left.','还剩一点空间。'))],
 meaning:[g('noun','ˈmiːnɪŋ','ˈmiːnɪŋ',s('The idea or information expressed by a word, action, or message.','含义；意义；词语、行为或信息所表达的意思。','The word has another meaning here.','这个词在这里有另一种含义。'))],
 meaningful:[g('adjective','ˈmiːnɪŋfəl','ˈmiːnɪŋfəl',s('Having importance, value, or a clear purpose.','有意义的；有价值或明确目的的。','A small habit can make a meaningful difference.','一个小习惯可以带来有意义的改变。'))],
 morning:[g('noun','ˈmɔːrnɪŋ','ˈmɔːnɪŋ',s('The early part of the day, before midday.','早晨；上午；中午以前的时段。','We read together every morning.','我们每天早晨一起阅读。'))],
 new:[g('adjective','nuː','njuː',s('Recently made, discovered, or experienced; not known before.','新的；新近产生、发现或接触到的。'))],
 not:[g('adverb','nɑːt','nɒt',s('Makes a statement or part of a statement negative.','不；没有；表示否定。','We have not finished yet.','我们还没有完成。'))],
 notice:[g('verb','ˈnoʊtɪs','ˈnəʊtɪs',s('To become aware of something by seeing, hearing, or thinking about it.','注意到；察觉。','Did you notice the change?','你注意到这个变化了吗？'))],
 off:[g('adverb','ɔːf','ɒf',s('Away from a place, position, or surface.','离开；移开；脱离某处或表面。'),s('Not operating, connected, or switched on.','关闭着；未运行或未接通。'))],
 one:[g('number','wʌn','wʌn',s('The number 1; a single person or thing.','一；一个。','One sentence is enough to begin.','从一句话就可以开始。'))],
 our:[g('determiner','aʊr','aʊə',s('Belonging or relating to the speaker and one or more other people.','我们的；与说话者及其他人有关的。','We opened our books.','我们打开了自己的书。'))],
 page:[g('noun','peɪdʒ','peɪdʒ',s('One side of a sheet in a book or document, or a screen of written content.','页；书籍、文档的一面或一屏文字内容。'))],
 phrase:[g('noun','freɪz','freɪz',s('A group of words used together to express an idea.','短语；一起表达某种意思的一组词。','Try using the phrase in a new sentence.','试着在新句子里使用这个短语。'))],
 plan:[g('verb','plæn','plæn',s('To decide in advance what to do or how to do it.','计划；预先决定做什么或如何做。','We planned a quiet afternoon.','我们计划度过一个安静的下午。'))],
 plane:[g('noun','pleɪn','pleɪn',s('A vehicle with wings that carries people or goods through the air.','飞机；靠机翼飞行、运送人或物品的交通工具。','The plane will take off soon.','飞机很快就要起飞了。'))],
 quiet:[g('adjective','ˈkwaɪət','ˈkwaɪət',s('Making little noise, or having little activity.','安静的；声音或活动很少的。'))],
 read:[g('verb','riːd','riːd',s('To look at written words and understand their meaning.','阅读；看文字并理解其含义。','I like to read before breakfast.','我喜欢在早餐前阅读。'))],
 return:[g('verb','rɪˈtɝːn','rɪˈtɜːn',s('To go or come back to a place or an earlier activity.','返回；回到原处或继续先前的活动。','We return to the page after a break.','休息后，我们回到这一页继续读。'))],
 sentence:[g('noun','ˈsentəns','ˈsentəns',s('A group of words expressing a complete statement, question, or command.','句子；表达完整陈述、问题或命令的一组词。'))],
 sit:[g('verb','sɪt','sɪt',s('To rest your body with your weight supported by your bottom.','坐；以臀部支撑身体。','Please sit beside me.','请坐在我旁边。'))],
 small:[g('adjective','smɔːl','smɔːl',s('Limited in size, amount, or degree.','小的；数量少或程度轻的。'))],
 space:[g('noun','speɪs','speɪs',s('An area that is empty, available, or left between things.','空间；空处；物体之间的间隔。','Leave some space for a new idea.','为新想法留出一些空间。'))],
 step:[g('noun','step','step',s('One movement of a foot when walking.','一步；行走时脚的一次移动。'),s('One action in a process of doing or achieving something.','步骤；完成某事过程中的一次行动。','A small step can make the task easier.','一个小步骤可以让任务更容易。'))],
 story:[g('noun','ˈstɔːri','ˈstɔːri',s('An account of events, real or imagined.','故事；对真实或想象中事件的叙述。'))],
 take:[g('verb','teɪk','teɪk',s('To get hold of something or move it from one place to another.','拿；取；带走。'),s('To need a particular amount of time.','花费、需要某段时间。','Reading this page takes a minute.','读这一页需要一分钟。'))],
 the:[g('article','ðə','ðə',s('Used before a noun when the person or thing is already known, identified, or clear from context.','这（那）个；用于已知、特指或语境明确的名词前。','Close the window beside you.','关上你旁边的那扇窗。'))],
 thing:[g('noun','θɪŋ','θɪŋ',s('An object, idea, action, event, or matter that is not named more precisely.','东西；事物；未具体指明的物体、想法或事情。'))],
 time:[g('noun','taɪm','taɪm',s('What is measured in seconds, minutes, hours, and other units.','时间；以秒、分、小时等计量的持续过程。'),s('An occasion or period suitable for an activity.','时机；适合某种活动的一段时间。','Morning is a good time to read.','早晨是阅读的好时机。'))],
 to:[g('preposition','tuː','tuː',s('Shows movement or direction toward a place, person, or result.','向；到；表示方向、对象或结果。','We returned to the room.','我们回到了房间。')),g('particle','tuː','tuː',s('Marks an infinitive before the base form of a verb.','用于动词原形前，构成不定式。','I want to read.','我想阅读。'))],
 try:[g('verb','traɪ','traɪ',s('To make an effort to do something.','尝试；努力做某事。','Try again when you are ready.','准备好后再试一次。'))],
 us:[g('pronoun','ʌs','ʌs',s('The speaker and one or more other people, used as the object of a verb or preposition.','我们；we 的宾格形式，用作动词或介词的宾语。','The story brings familiar words back to us.','故事让我们再次遇见熟悉的词。'))],
 we:[g('pronoun','wiː','wiː',s('The speaker and one or more other people, used as the subject of a verb.','我们；指说话者及其他人，用作主语。'))],
 will:[g('modal','wɪl','wɪl',s('Used with a verb to describe an expected or intended future action or event.','将；会；表示预期或打算发生的将来行为或事件。','The plane will leave soon.','飞机很快就会离开。'))],
 window:[g('noun','ˈwɪndoʊ','ˈwɪndəʊ',s('An opening with glass in a wall or vehicle that lets in light or allows a view.','窗；墙壁或车辆上有玻璃、可透光或向外看的开口。'))],
 word:[g('noun','wɝːd','wɜːd',s('A unit of language that has meaning and is spoken or written.','词；有意义的口语或书面语言单位。'))],
};
export const DEMO_FORMS={
 is:{headword:'be',us:'ɪz',uk:'ɪz',label:'third-person singular present / 现在时第三人称单数'},
 helps:{headword:'help',us:'helps',uk:'helps',label:'third-person singular present / 现在时第三人称单数'},
 brings:{headword:'bring',us:'brɪŋz',uk:'brɪŋz',label:'third-person singular present / 现在时第三人称单数'},
 coats:{headword:'coat',us:'koʊts',uk:'kəʊts',label:'plural / 复数'},
 changes:{headword:'change',us:'ˈtʃeɪndʒɪz',uk:'ˈtʃeɪndʒɪz',label:'plural noun or third-person singular verb / 名词复数或动词第三人称单数'},
 steps:{headword:'step',us:'steps',uk:'steps',label:'plural / 复数'},
 things:{headword:'thing',us:'θɪŋz',uk:'θɪŋz',label:'plural / 复数'},
 words:{headword:'word',us:'wɝːdz',uk:'wɜːdz',label:'plural / 复数'},
 planned:{headword:'plan',us:'plænd',uk:'plænd',label:'past tense and past participle / 过去式与过去分词'},
 reading:{headword:'read',us:'ˈriːdɪŋ',uk:'ˈriːdɪŋ',label:'present participle and gerund / 现在分词与动名词'},
};
export const DEMO_PHRASES={
 'take off':{type:'phrasal_verb',groups:[g('phrasal verb','teɪk ɔːf','teɪk ɒf',s('To remove an item of clothing from your body.','脱下衣物。','We take off our coats inside.','我们在室内脱下外套。'),s('For an aircraft to leave the ground and begin flying.','（飞机）起飞。','The plane will take off before dawn.','飞机将在黎明前起飞。'))]},
 'a little':{type:'fixed_expression',groups:[g('determiner',null,null,s('A small amount, often used before an uncountable noun.','一点；少量，常用于不可数名词前。','Leave a little space here.','在这里留一点空间。'))]},
 'lead to':{type:'phrasal_verb',groups:[g('phrasal verb',null,null,s('To cause a result or make it possible.','导致；带来某种结果。','Small steps can lead to lasting change.','小小的行动可以带来持久的改变。'))]},
 'bring back':{type:'phrasal_verb',groups:[g('phrasal verb',null,null,s('To return something, or make an earlier memory or feeling present again.','带回；使回想起。','The story brings back a familiar feeling.','这个故事唤回了一种熟悉的感觉。'))]},
 'return to':{type:'collocation',groups:[g('verb',null,null,s('To go back to a place or begin an activity again.','返回某处；重新继续某项活动。','We return to the page.','我们回到这一页。'))]},
 'try again':{type:'collocation',groups:[g('verb',null,null,s('To make another attempt.','再试一次；再次尝试。','Take a break, then try again.','休息一下，然后再试一次。'))]},
 'before dawn':{type:'collocation',groups:[g('adverb',null,null,s('Earlier than the first light of the day.','在黎明之前。','We will leave before dawn.','我们将在黎明前离开。'))]},
 'good time':{type:'collocation',groups:[g('noun',null,null,s('A suitable occasion for doing something, especially in “a good time to”.','适合做某事的时机，常用于 a good time to。','Now is a good time to begin.','现在是开始的好时机。'),s('An enjoyable experience, especially in “have a good time”.','愉快的经历，常用于 have a good time。','We had a good time reading together.','我们一起阅读，度过了愉快的时光。'))]},
};


for (const [word, definitions] of Object.entries(sampleWords)) {
  if (!Object.hasOwn(DEMO_WORDS, word)) DEMO_WORDS[word] = definitions;
}
DEMO_WORDS.time = time;
Object.assign(DEMO_FORMS, sampleForms);
Object.assign(DEMO_PHRASES, samplePhrases);
