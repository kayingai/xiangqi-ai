/* 多语言：简体中文 / 繁體中文 / English。页面文字以简体中文生成，显示时按所选语言转换。 */
(function () {
  "use strict";
  const KEY = "xiangqi-lang";
  let lang = "zh-CN";
  try { const v = localStorage.getItem(KEY); if (v === "zh-TW" || v === "en" || v === "zh-CN") lang = v; } catch (e) {}

  // 简体 -> 繁体（仅列出本页面用到的、字形不同的字）
  const TW = {
    "继":"繼","战":"戰","写":"寫","发":"發","关":"關","与":"與","个":"個","为":"為","义":"義","么":"麼","于":"於","亏":"虧","仅":"僅","从":"從","优":"優","会":"會","传":"傳","体":"體","余":"餘","侧":"側",
    "减":"減","决":"決","准":"準","则":"則","刚":"剛","别":"別","动":"動","势":"勢","区":"區","单":"單","占":"佔","压":"壓","双":"雙","变":"變","后":"後",
    "响":"響","围":"圍","国":"國","坏":"壞","处":"處","备":"備","复":"復","头":"頭","学":"學","实":"實","宫":"宮","宽":"寬","对":"對","将":"將","层":"層",
    "带":"帶","并":"並","开":"開","张":"張","当":"當","录":"錄","态":"態","总":"總","执":"執","报":"報","择":"擇","换":"換","数":"數","无":"無","时":"時",
    "显":"顯","暂":"暫","来":"來","样":"樣","标":"標","汇":"匯","没":"沒","测":"測","浏":"瀏","点":"點","烁":"爍","状":"狀","现":"現","画":"畫","盘":"盤",
    "种":"種","简":"簡","红":"紅","线":"線","练":"練","组":"組","终":"終","经":"經","结":"結","绕":"繞","给":"給","络":"絡","统":"統","缩":"縮","网":"網",
    "胜":"勝","获":"獲","蓝":"藍","规":"規","视":"視","览":"覽","觉":"覺","计":"計","认":"認","训":"訓","议":"議","记":"記","设":"設","评":"評","识":"識",
    "译":"譯","该":"該","说":"說","请":"請","读":"讀","调":"調","谱":"譜","负":"負","贡":"貢","责":"責","败":"敗","赢":"贏","转":"轉","轮":"輪","载":"載",
    "较":"較","输":"輸","边":"邊","过":"過","还":"還","这":"這","选":"選","进":"進","长":"長","间":"間","阶":"階","际":"際","随":"隨","隐":"隱","难":"難",
    "须":"須","顶":"頂","顺":"順","马":"馬","骤":"驟","齐":"齊","车":"車","帅":"帥","几":"幾","里":"裡","着":"著","击":"擊","出":"出","面":"面","只":"只",
    "范":"範","系":"係","干":"幹","台":"臺","云":"雲","冲":"衝","松":"鬆","据":"據","断":"斷","确":"確","称":"稱","码":"碼","检":"檢","连":"連","适":"適",
    "钟":"鐘","页":"頁","预":"預","术":"術","条":"條","尽":"盡","强":"強","众":"眾","内":"內","启":"啟","图":"圖","块":"塊","够":"夠","夹":"夾","宁":"寧",
    "审":"審","导":"導","尔":"爾","尘":"塵","尝":"嘗","属":"屬","岁":"歲","币":"幣","师":"師","帮":"幫","广":"廣","庄":"莊","庆":"慶","库":"庫","应":"應",
    "弃":"棄","弯":"彎","弹":"彈","忆":"憶","怀":"懷","悬":"懸","戏":"戲","户":"戶","扑":"撲","扩":"擴","扫":"掃","扬":"揚","扰":"擾","抚":"撫","抛":"拋",
    "拟":"擬","拥":"擁","拦":"攔","拨":"撥","损":"損","摇":"搖","敌":"敵","斗":"鬥","旧":"舊","晓":"曉","机":"機","杀":"殺","杂":"雜","权":"權","极":"極",
    "构":"構","枪":"槍","柜":"櫃","栏":"欄","树":"樹","桥":"橋","梦":"夢","欢":"歡","残":"殘","毁":"毀","气":"氣","汉":"漢","汤":"湯","沟":"溝","沪":"滬",
    "泪":"淚","泽":"澤","洁":"潔","浅":"淺","浆":"漿","浇":"澆","浊":"濁","浓":"濃","涛":"濤","润":"潤","涨":"漲","渐":"漸","温":"溫","湾":"灣","湿":"濕",
    "满":"滿","滤":"濾","灭":"滅","灯":"燈","灵":"靈","灿":"燦","炉":"爐","烦":"煩","烧":"燒","热爱":"熱","爱":"愛","爷":"爺","牵":"牽","犹":"猶","独":"獨",
    "猎":"獵","献":"獻","环":"環","电":"電","疗":"療","盐":"鹽","监":"監","盖":"蓋","睁":"睜","础":"礎","礼":"禮","祷":"禱","离":"離","积":"積","稳":"穩",
    "穷":"窮","竞":"競","笔":"筆","筑":"築","签":"簽","类":"類","粮":"糧","紧":"緊","纠":"糾","纪":"紀","约":"約","级":"級","纯":"純","纲":"綱","纳":"納",
    "纵":"縱","纸":"紙","纷":"紛","细":"細","织":"織","绑":"綁","绪":"緒","续":"續","维":"維","绵":"綿","编":"編","缘":"緣","缝":"縫","罚":"罰","罢":"罷",
    "罗":"羅","职":"職","联":"聯","聪":"聰","肃":"肅","肠":"腸","肤":"膚","肾":"腎","肿":"腫","胆":"膽","胜":"勝","胶":"膠","脑":"腦","脚":"腳","脱":"脫",
    "腊":"臘","舰":"艦","艺":"藝","节":"節","芦":"蘆","苏":"蘇","荐":"薦","药":"藥","莲":"蓮","获":"獲","虑":"慮","虽":"雖","虾":"蝦","蚁":"蟻","蚕":"蠶",
    "蛮":"蠻","补":"補","装":"裝","见":"見","观":"觀","觅":"覓","触":"觸","订":"訂","讨":"討","让":"讓","讪":"訕","讫":"訖","训":"訓","讯":"訊","记":"記",
    "讲":"講","讳":"諱","讶":"訝","许":"許","论":"論","讼":"訟","讽":"諷","设":"設","访":"訪","诀":"訣","证":"證","评":"評","识":"識","诈":"詐","诉":"訴",
    "诊":"診","词":"詞","译":"譯","试":"試","诗":"詩","诚":"誠","话":"話","诞":"誕","询":"詢","该":"該","详":"詳","语":"語","误":"誤","诱":"誘","说":"說",
    "请":"請","诸":"諸","诺":"諾","读":"讀","课":"課","谁":"誰","调":"調","谅":"諒","谈":"談","谊":"誼","谋":"謀","谎":"謊","谓":"謂","谜":"謎","谢":"謝",
    "谣":"謠","谨":"謹","谱":"譜","谷":"谷","贝":"貝","贞":"貞","负":"負","贡":"貢","财":"財","责":"責","贤":"賢","败":"敗","账":"賬","货":"貨","质":"質",
    "贩":"販","贪":"貪","贫":"貧","购":"購","贯":"貫","贱":"賤","贴":"貼","贵":"貴","贷":"貸","贸":"貿","费":"費","贺":"賀","贼":"賊","资":"資","赋":"賦",
    "赌":"賭","赏":"賞","赔":"賠","赖":"賴","赚":"賺","赛":"賽","赞":"讚","赠":"贈","赵":"趙","赶":"趕","趋":"趨","跃":"躍","践":"踐","踪":"蹤","躯":"軀",
    "车":"車","轨":"軌","轩":"軒","转":"轉","轮":"輪","软":"軟","轰":"轟","轻":"輕","载":"載","轿":"轎","较":"較","辅":"輔","辆":"輛","辈":"輩","辉":"輝",
    "输":"輸","辑":"輯","辞":"辭","辩":"辯","边":"邊","辽":"遼","达":"達","迁":"遷","过":"過","迈":"邁","运":"運","还":"還","进":"進","远":"遠","违":"違",
    "连":"連","迟":"遲","迹":"跡","适":"適","选":"選","递":"遞","逻":"邏","遗":"遺","遥":"遙","邓":"鄧","邮":"郵","邻":"鄰","郁":"鬱","郑":"鄭","酱":"醬",
    "释":"釋","针":"針","钉":"釘","钓":"釣","钟":"鐘","钢":"鋼","钥":"鑰","钦":"欽","钩":"鉤","钱":"錢","钻":"鑽","铁":"鐵","铃":"鈴","铅":"鉛","铜":"銅",
    "铝":"鋁","银":"銀","铸":"鑄","铺":"鋪","链":"鏈","销":"銷","锁":"鎖","锅":"鍋","锈":"鏽","锋":"鋒","锐":"銳","错":"錯","锡":"錫","锣":"鑼","锤":"錘",
    "锦":"錦","键":"鍵","锯":"鋸","锻":"鍛","镇":"鎮","镜":"鏡","长":"長","门":"門","闪":"閃","闭":"閉","问":"問","闯":"闖","闲":"閒","间":"間","闷":"悶",
    "闸":"閘","闹":"鬧","闻":"聞","阀":"閥","阁":"閣","阅":"閱","队":"隊","阳":"陽","阴":"陰","阵":"陣","阶":"階","际":"際","陆":"陸","陈":"陳","险":"險",
    "随":"隨","隐":"隱","隶":"隸","难":"難","雾":"霧","静":"靜","韩":"韓","韵":"韻","页":"頁","顶":"頂","项":"項","顺":"順","须":"須","顽":"頑","顾":"顧",
    "顿":"頓","颁":"頒","预":"預","领":"領","颇":"頗","频":"頻","颗":"顆","题":"題","颜":"顏","额":"額","风":"風","飘":"飄","飞":"飛","饭":"飯","饮":"飲",
    "饰":"飾","饱":"飽","馆":"館","马":"馬","驱":"驅","驳":"駁","驶":"駛","驻":"駐","驾":"駕","骂":"罵","骄":"驕","验":"驗","骑":"騎","骗":"騙","骤":"驟",
    "骨":"骨","脏":"髒","鱼":"魚","鲁":"魯","鲜":"鮮","鸟":"鳥","鸡":"雞","鸣":"鳴","鸭":"鴨","鹅":"鵝","鹰":"鷹","麦":"麥","黄":"黃","齐":"齊","齿":"齒",
    "龙":"龍","龟":"龜"
  };

  // English phrases. Longest match first, applied to each text node / attribute.
  const EN = {
    "中国象棋小 AI（浏览器版）": "Xiangqi Mini AI (browser)",
    "中国象棋小 AI": "Xiangqi Mini AI",
    "小神经网络评估 + alpha-beta 搜索，全部在浏览器本地运行": "Small neural-network evaluation + alpha-beta search, running locally in your browser",
    "语言": "Language",
    "对战模式": "Game mode",
    "人机对战（真人VS模型）": "Human vs Model",
    "真人VS函数": "Human vs Function",
    "模型VS函数": "Model vs Function",
    "模型VS函数：对战过程": "Model vs Function: game process",
    "神经网络模型与手写评估函数的对局过程和单步回放。": "Games between the neural-network model and the hand-written evaluation function, with step-by-step replay.",
    "神经网络模型与手写评估函数自动对弈，双方轮流执红。可以手动发起；页面打开期间，30 分钟内没有手动发起，就自动开始一局。": "The neural-network model and the hand-written evaluation function play automatically, alternating who plays Red. Start a game manually; while this page stays open, a game starts automatically if none is started manually for 30 minutes.",
    "说明：自动开局的计时只在本页面打开时运行，关闭页面后不会继续计时。对战记录保存在当前浏览器中。": "Note: the automatic-start timer only runs while this page is open. It does not run after the page is closed. Match records are saved in this browser.",
    "开始对战": "Start match",
    "停止本局": "Stop game",
    "自动开局": "Auto start",
    "本局": "This game",
    "尚未开始": "Not started",
    "对战记录": "Match records",
    "还没有对战记录": "No match records yet",
    "点击左侧对战记录中的任意一局，即可在这里单步回放。": "Click any game in the match records on the left to replay it here step by step.",
    "回到开局": "Go to start",
    "跳到终局": "Go to end",
    "回放进度": "Replay progress",
    "⏮ 开局": "⏮ Start",
    "终局 ⏭": "End ⏭",
    "◀ 上一步": "◀ Previous",
    "下一步 ▶": "Next ▶",
    "▶ 播放": "▶ Play",
    "❚❚ 暂停": "❚❚ Pause",
    "着法": "Moves",
    "神经网络模型": "Neural-network model",
    "手写评估函数": "Hand-written function",
    "模型与函数互相对弈": "Model and function play each other",

    "状态": "Status",
    "提示": "Hint",
    "加载中…": "Loading…",
    "准备中": "Preparing",
    "你执哪一方": "Your side",
    "执红（先行）": "Red (moves first)",
    "执黑（后行）": "Black (moves second)",
    "AI 难度（搜索深度）": "AI difficulty (search depth)",
    "简单（深度 2）": "Easy (depth 2)",
    "普通（深度 3）": "Normal (depth 3)",
    "较难（深度 4）": "Hard (depth 4)",
    "对手": "Opponent",
    "新对局": "New game",
    "悔棋": "Undo",
    "提示一步": "Hint",
    "翻转棋盘": "Flip board",
    "说明：模型是模仿手写评估训练的小网络，棋力有限。未实现长将、长捉判负；同一局面第三次出现按和棋处理。": "Note: the model is a small network trained to imitate the hand-written evaluation, so its strength is limited. Perpetual check and perpetual chase are not penalized; a position that appears for the third time is scored as a draw.",
    "拖动调整左右区域宽度，双击恢复默认": "Drag to resize the two sides; double-click to reset",
    "拖动调整宽度，双击恢复默认": "Drag to resize, double-click to reset",
    "右侧展示方式": "Right panel view",
    "过程展示": "Process view",
    "传统界面": "Classic view",
    "AI 的思考与行动": "How the AI thinks and acts",
    "像助手汇报工作进度一样，按顺序展示 AI 从观察局面到选出一步棋的过程。": "Like an assistant reporting progress, this shows step by step how the AI goes from observing the position to choosing a move.",
    "↻ 重播": "↻ Replay",
    "AI 是怎样选出一步棋的": "How the AI chooses a move",
    "从观察者的角度看：局面怎样进入神经网络，网络怎样给局面打分，搜索又怎样比较走法、选出行动。": "From an observer's view: how the position enters the neural network, how the network scores it, and how search compares moves and chooses the action.",
    "上一步": "Previous",
    "下一步": "Next",
    "逐步播放": "Play steps",
    "只看这一步": "Only this step",
    "显示全部": "Show all",
    "全部 6 步": "All 6 steps",
    "等待模型加载…": "Waiting for the model…",
    "象棋棋盘": "Xiangqi board",
    "暂停": "Pause",
    "已完成": "Done",
    "进行中": "Running",
    "等待": "Waiting",
    "观察棋盘": "Observe the board",
    "把局面变成数字": "Turn the position into numbers",
    "隐藏层计算": "Hidden-layer computation",
    "得到局面分数": "Get the position score",
    "比较候选走法": "Compare candidate moves",
    "选出行动": "Choose the action",
    "看到棋盘": "See the board",
    "变成数字": "Become numbers",
    "试走每一步": "Try each move",
    "神经网络": "neural network",
    "手写评估": "hand-written evaluation",
    "红方": "Red",
    "黑方": "Black",
    "红帅": "Red king", "红仕": "Red advisor", "红相": "Red elephant", "红马": "Red horse", "红车": "Red chariot", "红炮": "Red cannon", "红兵": "Red pawn",
    "黑将": "Black king", "黑士": "Black advisor", "黑象": "Black elephant", "黑马": "Black horse", "黑车": "Black chariot", "黑炮": "Black cannon", "黑卒": "Black pawn",
    "帅": "K", "将": "K", "仕": "A", "士": "A", "相": "B", "象": "B", "马": "N", "车": "R", "炮": "C", "兵": "P", "卒": "P",
    "楚河": "Chu River",
    "汉界": "Han Border",
    "你赢了！": "You win!",
    "模型获胜。": "The model wins.",
    "函数获胜。": "The function wins.",
    "AI 获胜。": "The AI wins.",
    "和棋。": "Draw.",
    "局面重复出现，按和棋处理。": "The position repeated, so the game is a draw.",
    "步数过多，按和棋处理。": "Too many moves, so the game is a draw.",
    "无子可走": "no legal move",
    "无子可走）": "no legal move)",
    "被将军！": "is in check!",
    "轮到": "Turn: ",
    "（你）": " (you)",
    "（模型）": " (model)",
    "（函数）": " (function)",
    "（AI）": " (AI)",
    "AI 思考中…": "AI is thinking…",
    "AI 正在展示思考过程，随后落子…": "AI is showing its thinking, then it will move…",
    "AI 已想好，正在右侧展示思考过程，播放完后落子。": "The AI has decided and is showing its thinking on the right. It moves after the steps finish.",
    "AI 正在展示思考过程，随后落子，请稍候。": "The AI is showing its thinking and will move afterwards. Please wait.",
    "AI 正在思考，请稍候。": "The AI is thinking. Please wait.",
    "还没轮到你走。": "It is not your turn yet.",
    "对局已结束，请点击“新对局”。": "The game is over. Click “New game”.",
    "没有可悔的棋。": "There is no move to undo.",
    "已悔棋。": "Move undone.",
    "现在不能提示。": "A hint is not available now.",
    "这里没有棋子，请先点击你自己的棋子。": "There is no piece here. Click one of your own pieces first.",
    "这是对方的棋子，请选择你自己的棋子（": "That is the opponent's piece. Choose one of your own pieces (",
    "已选择": "Selected",
    "可走": "can move to",

    "（蓝点）": " (blue dots)",
    "不合法：": "Illegal: ",
    "上没有棋子。": " has no piece.",
    "上是对方的棋子。": " has the opponent's piece.",
    "不符合走法规则，或走后会被将军。": " breaks the movement rules, or would leave the king in check.",
    "不能从": "cannot move from",
    "走到": "to",
    "你走：": "You played: ",
    "AI 走：": "AI played: ",
    "建议：": "Suggestion: ",
    "（评估": "(score",
    "用时": "time",
    "秒）": "s)",
    "搜索深度已设为": "Search depth set to",
    "新对局开始，你执": "New game. You play ",
    "真人VS函数：你的对手是手写评估函数。": "Human vs Function: your opponent is the hand-written evaluation function.",
    "人机对战（真人VS模型）：你的对手是神经网络模型。": "Human vs Model: your opponent is the neural-network model.",
    "模型VS函数：神经网络模型与手写评估函数自动对弈。": "Model vs Function: the neural-network model and the hand-written evaluation function play automatically.",
    "模型VS函数由双方自动对弈，请用右侧的回放按钮查看过程。": "In Model vs Function both sides play automatically. Use the replay buttons on the right to review the game.",
    "模型VS函数：点击“开始对战”发起一局": "Model vs Function: click “Start match” to begin a game",
    "模型VS函数进行中：第": "Model vs Function in progress: move",
    "手，轮到": ", turn: ",
    "回放：": "Replay: ",
    "本局结束：": "Game over: ",
    "模型胜": "Model wins",
    "函数胜": "Function wins",


    "未完成": "Unfinished",
    "手动发起": "Started manually",
    "自动发起": "Started automatically",
    "手动": "Manual",
    "自动": "Auto",
    "模型执红": "Model plays Red",
    "模型执黑": "Model plays Black",
    "函数执红": "Function plays Red",
    "函数执黑": "Function plays Black",
    "模型执": "Model plays ",
    "函数执": "Function plays ",
    "已走": "played",
    "共": "total",
    "局：": " games: ",
    "模型胜": "model wins",
    "函数胜": "function wins",
    "距下次自动开局": "Next auto start in",
    "本局进行中，": "Game in progress, ",

    "秒": "s",
    "对局进行中（": "Game in progress (",
    "最近一步：": "last move: ",
    "还没有对局。点击“开始对战”发起一局。": "No game yet. Click “Start match” to begin one.",
    "第": "Ply",

    "（终局）": " (final)",
    "已停止本局，已记录为未完成。": "Game stopped and recorded as unfinished.",
    "模型VS函数结束：": "Model vs Function finished: ",
    "吃": "captures ",
    "已加载": "Loaded",
    "内嵌权重，隐藏层": "embedded weights, hidden layer",
    "隐藏层": "hidden layer",
    "未能加载模型，已改用手写评估": "Model failed to load; using the hand-written evaluation",
    "未能加载模型": "Model failed to load",
    "正在尝试读取 model.json…": "Trying to read model.json…",
    "当前使用手写评估（对照）": "Using the hand-written evaluation",
    "内嵌权重读取失败：": "Failed to read embedded weights: ",
    "双方大致均势": "roughly balanced",
    "略占优势": "slightly better",
    "略处下风": "slightly worse",
    "明显占优": "clearly better",
    "明显处于劣势": "clearly worse",
    "优势很大": "much better",
    "劣势很大": "much worse",
    "必胜（将死对方）": "winning (checkmate)",
    "必败（被将死）": "losing (checkmated)",
    "当前局面": "the current position",
    "终局局面": "the final position",
    "如果现在由 AI 走": "If the AI moved now",
    "AI 正在决定": "AI is deciding",
    "对局已结束": "Game over",
    "正在比较各种走法…": "Comparing moves…",
    "等待 AI 走棋…": "Waiting for the AI…",
    "等待 AI 走棋。": "Waiting for the AI.",
    "等待比较结果。": "Waiting for the comparison.",
    "等待比较结果…": "Waiting for the comparison…",
    "AI 正在思考，比较各种走法…": "The AI is thinking and comparing moves…",
    "AI 正在思考。下面先展示它看到的局面和网络的计算。": "The AI is thinking. Below is the position it sees and the network's computation.",
    "现在轮到你走。下面演示：如果现在由 AI 来走，它会怎样一步步选出行动。": "It is your turn. Below: if the AI moved now, how it would choose its action step by step.",
    "对局已结束。下面展示网络对终局局面的计算。": "The game is over. Below is the network's computation for the final position.",
    "对局已结束，不再选棋。": "The game is over; no move is chosen.",
    "（当前 AI 用手写评估选棋）": " (the AI is currently choosing with the hand-written evaluation)",
    "（模型尚未加载）": " (model not loaded yet)",
    "当前 AI 用手写评估打分，网络分数仅供观察。": "The AI currently scores with the hand-written evaluation; the network score is shown for observation only.",
    "这个局面只有这一种合法走法。": "This position has only one legal move.",
    "这个局面只有这一种合法走法，所以只能走它。": "This position has only one legal move, so that is the move.",
    "这个局面没有合法走法。": "This position has no legal move.",
    "），按搜索顺序取靠前的一步。": "), so the earlier move in search order is chosen.",
    "同分时选搜索顺序中靠前的那一步（搜索先考虑吃子）。": "On a tie, the earlier move in search order is chosen (search considers captures first).",
    "分数相同，都是": "have the same score,",
    "它和「": "It and “",
    "第二名「": "The runner-up “",
    "比第二名「": "higher than the runner-up “",
    "和第二名「": "Tied with the runner-up “",
    "」至多": "” is at most",
    "」是": "” is",
    "」同分（": "” with the same score (",
    "」高": "” by",
    "」的分数至多为": "” is at most",
    "，低于这一步的": ", lower than this move's",
    "这一步的结果是": "This move's result is",
    "这一步比第二名「": "This move is higher than the runner-up “",
    "，所以这一步更好。": ", so this move is better.",
    "），所以被选中。": "), so it is chosen.",
    "它的分数是": "Its score is",
    "带 “≤” 的是提前停止计算得到的上限。": "Scores marked “≤” are upper bounds from an early cutoff.",
    "神经网络尚未加载。": "The neural network is not loaded yet.",
    "神经网络尚未加载，无法把局面变成数字。": "The neural network is not loaded, so the position cannot be turned into numbers.",
    "模型未加载，无法使用神经网络。": "The model is not loaded, so the neural network cannot be used.",
    "把棋盘翻译成网络能读的": "The board is translated into",
    "个数字：每种棋子一张位置表，再加上轮到谁走等信息。": "numbers the network can read: one position map per piece type, plus whose turn it is and similar information.",
    "看到": "Sees ",
    "下面展示 AI 在第": "Below: how the AI, before move",
    "下面演示 AI 在第": "Below: how the AI, before move",
    "手落子之前，是怎样一步步选出这一步的。步骤播放完后，AI 才会在棋盘上落子。": ", chooses this move step by step. The AI moves on the board only after these steps finish.",
    "手走棋之前，是怎样一步步选出这一步的。": ", chose this move step by step.",
    "AI 第": "Before the AI's move",
    "手之前": "",
    "AI 即将走出（第": "The AI is about to play (move",
    "AI 刚才的选择（第": "The AI's last choice (move",
    "AI 最终走出": "The AI finally played",
    "AI 走出了": "The AI played",
    "AI 会走": "The AI would play",
    "最终选出": "Final choice:",
    "最佳": "Best",

    "搜索分数": "search score",
    "搜索深度": "search depth",
    "单元": "Unit",
    "个激活值": "activations",
    "各乘输出权重": "each times its output weight",
    "输入": "Input",
    "个数字": "numbers",
    "激活": "Active",
    "压缩到": "squashed to",
    "−1 到 1": "−1 to 1",
    "含偏置": "incl. bias",
    "加权和": "weighted sum",
    "轮到谁走": "side to move",
    "棋子": "pieces",
    "子": "pieces",
    "激活（蓝色越深越强）": "active (darker blue = stronger)",
    "哪些隐藏单元对分数影响最大": "Which hidden units affect the score most",
    "展开 14 张位置表": "Show the 14 position maps",
    "14 张位置表（每种棋子一张，数字是这种棋子的个数）": "14 position maps (one per piece type; the number is how many of that piece)",
    "另外 16 个数字": "16 other numbers",
    "所在的格子为 1，其余为 0；共": "squares are 1 and the rest are 0; total",
    "棋盘示意": "Board sketch",
    "查看全部": "Show all",
    "种走法": "moves",
    "种合法走法逐一试走，往后推演": "legal moves are tried one by one, looking ahead",
    "层，末端局面交给": "plies, and the leaf positions are given to",
    "层，末端的局面交给": "plies, and the leaf positions are given to",
    "打分，再比较各走法的分数。": "for scoring, then the move scores are compared.",
    "打分，再把分数换算回当前走子方。": "for scoring, then converted back to the side to move.",
    "改用手写评估给局面打分：": "uses the hand-written evaluation to score positions:",
    "搜索把每种合法走法都试走一遍，往后推演": "Search tries every legal move and looks ahead",
    "搜索把": "Search takes the",
    "网络把隐藏层的结果汇总成一个分数。": "The network combines the hidden-layer results into one score.",
    "神经网络不能直接看棋盘，要先把局面变成一串数字。": "The neural network cannot read the board directly; the position is first turned into numbers.",
    "一切从棋盘上的局面开始：每个棋子在哪里，以及轮到谁走。": "Everything starts from the position: where each piece is, and whose turn it is.",
    "每个隐藏单元把输入加权求和，再用 ReLU 去掉负数。": "Each hidden unit computes a weighted sum of the inputs, then ReLU removes negative values.",
    "神经网络到这里就结束了：它只给局面打分，不会直接说出走哪一步。": "The neural network ends here: it only scores the position and does not directly say which move to play.",
    "网络只认识数字：把每种棋子的位置分别记成一张 0/1 表，再加上轮到谁走等信息。": "The network only understands numbers: each piece type's positions become a 0/1 map, plus whose turn it is.",
    "把激活的隐藏单元按各自的输出权重加起来，再压缩、换算，得到一个表示局面好坏的分数。": "Active hidden units are added up with their output weights, then squashed and rescaled into a score for how good the position is.",
    "把激活值按输出权重汇总，得到这个局面的分数": "The activations are combined by output weights into this position's score",
    "比较所有候选走法的搜索分数，选出分数最高的那一步，这就是最终的行动。": "The search scores of all candidate moves are compared, and the highest-scoring move is the final action.",
    "64 个隐藏单元各自对输入加权求和，再用 ReLU 去掉负数，得到激活值。": "Each of the 64 hidden units computes a weighted sum of the inputs, then ReLU removes negatives, giving activations.",
    "64 个隐藏单元各自给输入数字加权求和，再用 ReLU 把负数变成 0，得到一组“激活值”。": "Each of the 64 hidden units computes a weighted sum of the input numbers, then ReLU turns negatives into 0, giving a set of activations.",
    "每个小方块是一个隐藏单元，蓝色表示被激活": "Each small square is a hidden unit; blue means active",
    "小结：神经网络负责给局面打分；搜索负责试走和比较，最后选出行动。分数从": "Summary: the neural network scores positions; search tries and compares moves, then chooses the action. Scores are from ",
    "的角度看。": "'s point of view.",
    "注意：展示用的分析与实际选棋结果不一致。": "Note: the analysis shown differs from the move actually chosen.",
    "注意：实际走出的一步与分析选出的一步不同。": "Note: the move actually played differs from the move chosen by the analysis.",
    "棋盘": "Board",
    "数字": "Numbers",
    "隐藏层": "Hidden layer",
    "局面分数": "Position score",
    "搜索比较各走法": "Search compares moves",
    "选出": "Choose ",
    "结果": "Result",
    "下面展示": "Shown below:",
    "下面演示": "Shown below:",
    "贡献": "contribution",
    "输出权重": "output weight",
    "ReLU 后": "after ReLU",
    "思考中 · 第": "Thinking · step",
    "思考中…": "Thinking…",
    "已完成 · 6 / 6 步": "Done · 6 / 6 steps",
    "步：": ": ",
    "红 ": "Red ",
    "黑 ": "Black ",

    "看，": "view, ",
    "胜，": " wins, ",
    "（吃": " (captures ",
    "：从": ": from",








    "模型": "Model",
    "函数": "Function",
    "和棋": "Draw",
    "走.": "to move.",
    "走,": "to move,",
    "你走": "you to move",
    "非零": "non-zero",
    "个": "",
    "最强": "strongest",
    "分": "pts",
    "手": "moves",
    "深度": "depth",
    "打分": "scoring",
    "分工": "Roles",
    "负责给局面打分": "scores positions",
    "搜索负责试走, 比较各走法, 并": "search tries and compares moves, and",
    "搜索负责试走，比较各走法，并": "search tries and compares moves, and",
    "最终行动": "chooses the final action",
    "所在的格子为 1": " squares are 1",
    "全": "All",
    "观察的局面": "Observed position",
    "往后看": "Look ahead",
    "层": "plies",
    "整个演示都围绕这个局面展开.": "The whole demonstration is about this position.",
    "整个演示都围绕这个局面展开。": "The whole demonstration is about this position.",
    "每种": "each",
    "一张表": "one map",
    "的位置表": " position map",
    "空 = 0": "empty = 0",
    "黑方走记 0": "Black to move = 0",
    "Black走记 0": "Black to move = 0",
    "各种数量": "counts by piece",
    "各兵种数量": "counts by piece",
    "每种数量 ÷ 5": "each count ÷ 5",
    "子力差": "material difference",
    "从走子方看": "from the side to move",
    "其中": "of which",
    "不是 0": "are not 0",
    "这就是网络的输入.": "That is the network input.",
    "这就是网络的输入。": "That is the network input.",
    "各自": "each",
    "加权求和": "weighted sum",
    "未激活": "inactive",
    "本次激活": "active this time",
    "以激活最强的单元": "Take the strongest active unit",
    "为例": "as an example",
    "保留": "kept",
    "大于 0 就原样保留": "greater than 0 is kept",
    "小于等于 0 就变成 0": "0 or less becomes 0",
    "这个单元不激活": "this unit is inactive",
    "相加": "sum",
    "换算": "rescale",
    "分数": "score",
    "不利于": "bad for",
    "利于": "good for",
    "当前走子方": "side to move",
    "的角度看": "'s point of view",
    "正分表示": "positive means",
    "占优": "is better",
    "负分表示": "negative means",
    "吃亏": "is worse",
    "不会直接说出该走哪一步": "does not directly say which move to play",
    "要决定走法, 需要下一步的搜索.": "Choosing a move needs the next step, search.",
    "要决定走法，需要下一步的搜索。": "Choosing a move needs the next step, search.",
    "总共有": "there are",
    "合法走法": "legal moves",
    "越高越好": "higher is better",
    "箭头是排名前": "Arrows show the top",
    "的走法, 实线是第 1 名.": "moves; the solid line is rank 1.",
    "的走法，实线是第 1 名。": "moves; the solid line is rank 1.",
    "已选": "chosen",
    "的分数是搜索为了加快速度提前停止计算时得到的上限": "scores are upper bounds when search stopped early to save time",
    "真实分数不会更高, 但可能更低.": "the true score is not higher, but may be lower.",
    "真实分数不会更高，但可能更低。": "the true score is not higher, but may be lower.",
    "斜纹柱表示上限.": "Hatched bars are upper bounds.",
    "斜纹柱表示上限。": "Hatched bars are upper bounds.",
    "这里的分数是往后看": "These scores look ahead",
    "层之后的结果, 和第 4 步只看": "plies, unlike step 4 which only scores",
    "层之后的结果，和第 4 步只看": "plies, unlike step 4 which only scores",
    "的分数不是一回事.": ".",
    "的分数不是一回事。": ".",
    "第": "Step",
    "如果现在由 AI 来走, 它会怎样一步步选出行动.": "if the AI moved now, how it would choose an action step by step.",
    "现在轮到你走.": "It is your turn.",
    "走棋之前": "",
    "是怎样一步步选出这一步的.": "chose this move step by step.",
    "是怎样一步步选出这一步的。": "chose this move step by step.",
    "现在轮到你走。下面演示：如果现在由 AI 来走，它会怎样一步步选出行动。": "It is your turn. Below: if the AI moved now, how it would choose an action step by step.",
    "）走。": ") to move.",
    "搜索负责试走，比较各走法，并选出最终行动。": "search tries and compares moves, and chooses the final action.",
    "搜索负责试走，比较各走法，并": "search tries and compares moves, and ",
    "64 个隐藏单元": "64 hidden units",
    "规则：": "rule: ",
    "局面": "position",
    "注意：": "Note: ",
    "到这里就结束了。它只给局面打分，": "ends here. It only scores the position, ",
    "总共有": "there are ",
    "种合法走法": " legal moves",
    "分数从": "Scores are from ",
    "的角度": "'s point of view",
    "带 “≤” 的": "Scores marked “≤” ",
    "二": "2",
    "搜索": "search",
    "负责": "",
    "比较各走法": "compares moves",
    "现在轮到你走。下面展示：如果现在由 AI 来走，它会怎样一步步选出行动。": "It is your turn. Below: if the AI moved now, how it would choose an action step by step.",
    "走。": " to move.",
    "对": "vs",
    "试走": "tries moves",
    "并选出": "and chooses",
    "并": "and",
    "有子 = 1": "piece = 1",
    "红方走记 1": "Red to move = 1",
    "Red走记 1": "Red to move = 1",
    "合计": "total",
    "所有单元的贡献之和": "sum of all unit contributions",
    "再加上偏置，就是 z。": "plus the bias, is z.",
    "再加上偏置, 就是 z.": "plus the bias, is z.",
    "到这里就结束了。它只给": "ends here. It only scores",
    "到这里就结束了.它只给": "ends here. It only scores",
    "轮到": "Turn: ",
    "总共有": "there are",
    "有": "has",
    "从": "From ",
    "带 “≤” 的分数是搜索为了加快速度提前停止计算时得到的上限：真实分数不会更高，但可能更低。斜纹柱表示上限。": "Scores marked “≤” are upper bounds from stopping early to save time: the true score is not higher, but may be lower. Hatched bars are upper bounds.",
    "共有": "there are ",
    "所有": "all ",
    "的贡献之和": " units' contributions summed ",
    "的贡献相加": " units' contributions summed ",
    "神经网络模型与手写评估函数": "Neural-network model and hand-written function",
    "模型未加载，红黑双方都用手写评估": "Model not loaded; both sides use the hand-written evaluation",
    "与": " and ",
  };

  const enKeys = Object.keys(EN).sort((a, b) => b.length - a.length);
  const CN_NUM = { "一": "1", "二": "2", "三": "3", "四": "4", "五": "5", "六": "6", "七": "7", "八": "8", "九": "9" };
  const PIECE_EN = { "帅": "K", "将": "K", "仕": "A", "士": "A", "相": "E", "象": "E", "马": "H", "车": "R", "炮": "C", "兵": "P", "卒": "P" };
  const ACT = { "进": "+", "退": "-", "平": "=" };

  function translateMoveNotation(s) {
    return s.replace(/([前后中])?([帅将仕士相象马车炮兵卒])([一二三四五六七八九1-9])([进退平])([一二三四五六七八九1-9])/g,
      (m, tag, piece, a, act, b) => (tag ? ({ "前": "F", "中": "M", "后": "B" }[tag]) : "") + PIECE_EN[piece] + (CN_NUM[a] || a) + ACT[act] + (CN_NUM[b] || b));
  }

  function toEnglish(s) {
    if (!/[\u4e00-\u9fff]/.test(s)) return s;
    let out = translateMoveNotation(s);
    for (const k of enKeys) {
      if (out.indexOf(k) !== -1) out = out.split(k).join(EN[k]);
    }
    // tidy spaces around punctuation
    out = out.replace(/（/g, " (").replace(/）/g, ")").replace(/，/g, ", ").replace(/：/g, ": ").replace(/。/g, ".").replace(/[“”]/g, '"').replace(/、/g, ", ").replace(/；/g, "; ");
    out = out.replace(/\s+([,.;:!?])/g, "$1").replace(/[ \t]{2,}/g, " ");
    return out;
  }
  function toTraditional(s) {
    let out = "";
    for (const ch of s) out += TW[ch] || ch;
    return out;
  }
  function tr(s) {
    if (lang === "zh-TW") return toTraditional(s);
    if (lang === "en") return toEnglish(s);
    return s;
  }

  const ATTRS = ["title", "aria-label", "placeholder"];
  const textSrc = new WeakMap();
  const textShown = new WeakMap();
  const attrSrc = new WeakMap();
  const attrShown = new WeakMap();

  function translateText(node) {
    const cur = node.nodeValue;
    let src = textSrc.get(node);
    if (src === undefined || cur !== textShown.get(node)) src = cur;
    const out = tr(src);
    if (cur !== out) node.nodeValue = out;
    textSrc.set(node, src);
    textShown.set(node, out);
  }
  function translateAttrs(el) {
    let srcs = attrSrc.get(el), shown = attrShown.get(el);
    if (!srcs) { srcs = {}; shown = {}; attrSrc.set(el, srcs); attrShown.set(el, shown); }
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const cur = el.getAttribute(a);
      if (srcs[a] === undefined || cur !== shown[a]) srcs[a] = cur;
      const out = tr(srcs[a]);
      if (cur !== out) el.setAttribute(a, out);
      shown[a] = out;
    }
  }
  function walk(node) {
    if (node.nodeType === 3) { translateText(node); return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === "SCRIPT" || node.tagName === "STYLE" || node.id === "lang-switch") return;
    translateAttrs(node);
    for (const c of node.childNodes) walk(c);
  }

  let observer = null;
  function apply() {
    if (observer) observer.disconnect();
    walk(document.documentElement);
    document.documentElement.lang = lang;
    document.title = tr("中国象棋小 AI（浏览器版）");
    document.querySelectorAll("#lang-switch button").forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
    if (observer) observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function setLang(l) {
    if (l !== "zh-CN" && l !== "zh-TW" && l !== "en") return;
    lang = l;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
  }

  function start() {
    observer = new MutationObserver(() => apply());
    document.querySelectorAll("#lang-switch button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
    apply();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.XiangqiI18n = { get lang() { return lang; }, setLang, tr, toEnglish, toTraditional };
})();
