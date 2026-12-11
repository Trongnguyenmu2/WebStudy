// ============================================================
// ENGLISH-ANALYZER.JS
// Phân tích đề / văn bản Tiếng Anh theo trình độ mục tiêu (A1-A2, B1-B2, B2+)
// Chạy 100% cục bộ trên trình duyệt: phân loại cấp độ từ vựng,
// đối chiếu Sổ tay cá nhân và gắn chú thích cấu trúc ngữ pháp.
// ============================================================

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "so", "yet", "for", "nor",
  "in", "on", "at", "to", "from", "by", "with", "of", "about", "as", "into",
  "like", "through", "after", "over", "between", "out", "against", "during",
  "without", "before", "under", "around", "among", "i", "you", "he", "she",
  "it", "we", "they", "me", "him", "her", "us", "them", "my", "your", "his",
  "its", "our", "their", "mine", "yours", "hers", "ours", "theirs", "this",
  "that", "these", "those", "am", "is", "are", "was", "were", "be", "been",
  "being", "do", "does", "did", "have", "has", "had", "will", "would", "can",
  "could", "shall", "should", "may", "might", "must", "not", "no", "yes",
  "what", "which", "who", "whom", "whose", "where", "when", "why", "how",
  "there", "here", "all", "any", "both", "each", "few", "more", "most",
  "other", "some", "such", "than", "too", "very", "just", "only", "also"
]);

const A1_A2_WORDS = new Set([
  "able", "accept", "across", "act", "active", "activity", "add", "address",
  "advice", "advise", "afraid", "afternoon", "again", "age", "ago", "agree",
  "air", "airport", "almost", "alone", "along", "already", "always", "amazing",
  "angry", "animal", "answer", "anyone", "anything", "anyway", "apartment",
  "appear", "apple", "area", "arm", "arrive", "art", "article", "ask",
  "asleep", "attack", "attention", "aunt", "autumn", "away", "baby", "back",
  "bad", "bag", "ball", "banana", "band", "bank", "bar", "base", "basic",
  "bath", "beach", "bear", "beautiful", "because", "become", "bed", "bedroom",
  "begin", "beginning", "behind", "believe", "below", "best", "better", "big",
  "bike", "bill", "bird", "birth", "birthday", "bit", "black", "block", "blood",
  "blue", "board", "boat", "body", "book", "boring", "born", "borrow", "boss",
  "both", "bottle", "bottom", "box", "boy", "brain", "bread", "break",
  "breakfast", "bridge", "bright", "bring", "brother", "brown", "build",
  "building", "bus", "business", "busy", "buy", "cake", "call", "calm",
  "camera", "camp", "capital", "car", "card", "care", "careful", "carry",
  "case", "cat", "catch", "cause", "center", "centre", "century", "certain",
  "chair", "chance", "change", "cheap", "check", "cheese", "chicken", "child",
  "children", "choice", "choose", "city", "class", "classroom", "clean",
  "clear", "clearly", "clever", "climb", "clock", "close", "closed", "clothes",
  "cloud", "cloudy", "club", "coat", "coffee", "cold", "collect", "college",
  "color", "colour", "come", "common", "company", "compare", "complete",
  "computer", "concert", "condition", "connect", "continue", "control",
  "conversation", "cook", "cool", "copy", "corner", "correct", "cost",
  "count", "country", "course", "cousin", "cover", "cow", "crazy", "create",
  "cross", "cry", "culture", "cup", "customer", "cut", "dad", "daily",
  "dance", "danger", "dangerous", "dark", "date", "daughter", "day", "dead",
  "deal", "dear", "decide", "deep", "degree", "delicious", "describe",
  "design", "desk", "detail", "diary", "dictionary", "die", "different",
  "difficult", "dinner", "dirty", "discuss", "dish", "doctor", "dog",
  "dollar", "door", "double", "down", "draw", "dream", "dress", "drink",
  "drive", "driver", "drop", "dry", "ear", "early", "earn", "earth", "east",
  "easy", "eat", "education", "effect", "egg", "eight", "either", "electric",
  "elephant", "else", "email", "empty", "end", "energy", "engine", "engineer",
  "enjoy", "enough", "enter", "entrance", "equal", "especially", "even",
  "evening", "event", "ever", "every", "everybody", "everyone", "everything",
  "everywhere", "exact", "exactly", "exam", "example", "excellent", "except",
  "excited", "exciting", "excuse", "exercise", "expensive", "experience",
  "explain", "extra", "eye", "face", "fact", "factory", "fail", "fair",
  "fall", "false", "family", "famous", "fan", "fantastic", "far", "farm",
  "farmer", "fast", "fat", "father", "favorite", "favourite", "fear", "feel",
  "feeling", "festival", "fever", "field", "fight", "figure", "fill", "film",
  "final", "finally", "find", "fine", "finger", "finish", "fire", "first",
  "fish", "fit", "five", "fix", "flat", "flight", "floor", "flower", "fly",
  "focus", "follow", "food", "foot", "football", "foreign", "forest", "forget",
  "fork", "form", "four", "free", "fresh", "fridge", "friend", "friendly",
  "front", "fruit", "full", "fun", "funny", "future", "game", "garden",
  "gas", "gate", "general", "gentleman", "get", "gift", "girl", "give",
  "glad", "glass", "glasses", "go", "goal", "gold", "good", "goodbye",
  "grade", "grammar", "grandfather", "grandmother", "grass", "great", "green",
  "grey", "ground", "group", "grow", "guess", "guest", "guide", "guitar",
  "guy", "habit", "hair", "half", "hall", "hand", "happen", "happy", "hard",
  "hardly", "hat", "hate", "head", "health", "healthy", "hear", "heart",
  "heat", "heavy", "hello", "help", "helpful", "high", "hill", "history",
  "hit", "hobby", "hold", "holiday", "home", "homework", "honest", "hope",
  "horse", "hospital", "hot", "hotel", "hour", "house", "huge", "human",
  "hundred", "hungry", "hurry", "hurt", "husband", "ice", "idea", "ill",
  "image", "imagine", "important", "improve", "include", "information",
  "inside", "instead", "interest", "interested", "interesting", "internet",
  "interview", "introduce", "invite", "island", "item", "jacket", "job",
  "join", "journey", "juice", "jump", "keep", "key", "kick", "kid", "kill",
  "kind", "king", "kitchen", "knee", "knife", "know", "knowledge", "lake",
  "lamp", "land", "language", "large", "last", "late", "later", "laugh",
  "lazy", "lead", "leader", "learn", "least", "leave", "left", "leg", "lend",
  "less", "lesson", "let", "letter", "level", "library", "lie", "life",
  "light", "line", "lion", "lip", "list", "listen", "little", "live",
  "local", "lock", "long", "look", "lose", "lost", "lot", "loud", "love",
  "lovely", "low", "luck", "lucky", "lunch", "machine", "mad", "magazine",
  "magic", "mail", "main", "mainly", "make", "man", "manage", "manager",
  "many", "map", "mark", "market", "marry", "match", "matter", "maybe",
  "meal", "mean", "meaning", "meat", "medicine", "meet", "meeting", "member",
  "memory", "mention", "menu", "message", "metal", "meter", "middle", "milk",
  "million", "mind", "minute", "mirror", "miss", "mistake", "mix", "mobile",
  "model", "modern", "moment", "money", "monkey", "month", "moon", "morning",
  "mother", "mountain", "mouse", "mouth", "move", "movie", "much", "museum",
  "music", "musician", "name", "narrow", "nation", "national", "natural",
  "nature", "near", "nearly", "necessary", "neck", "need", "neighbor",
  "neighbour", "neither", "nervous", "net", "network", "never", "new", "news",
  "newspaper", "next", "nice", "night", "nine", "nobody", "noise", "noisy",
  "none", "noon", "normal", "north", "nose", "note", "nothing", "notice",
  "now", "number", "nurse", "object", "ocean", "offer", "office", "often",
  "oil", "okay", "old", "once", "one", "online", "open", "opinion",
  "opposite", "order", "ordinary", "other", "outside", "own", "owner", "pack",
  "page", "pain", "paint", "pair", "palace", "paper", "parent", "park",
  "part", "partner", "party", "pass", "passenger", "passport", "past",
  "path", "patient", "pay", "peace", "pen", "pencil", "people", "pepper",
  "perfect", "perhaps", "period", "person", "personal", "pet", "phone",
  "photo", "photograph", "piano", "pick", "picnic", "picture", "piece",
  "pig", "pilot", "pink", "place", "plan", "plane", "planet", "plant",
  "plastic", "plate", "play", "player", "pleasant", "please", "pleased",
  "plenty", "pocket", "poem", "point", "police", "polite", "pool", "poor",
  "popular", "possible", "post", "potato", "pound", "power", "practice",
  "practise", "prefer", "prepare", "present", "pretty", "price", "print",
  "prison", "private", "prize", "probably", "problem", "produce", "product",
  "program", "programme", "project", "promise", "pronounce", "protect",
  "proud", "prove", "provide", "public", "pull", "pupil", "purple",
  "purpose", "push", "put", "quarter", "queen", "question", "quick",
  "quickly", "quiet", "quite", "quiz", "race", "radio", "rain", "rainy",
  "raise", "reach", "read", "reader", "ready", "real", "realize", "really",
  "reason", "receive", "recent", "recently", "record", "red", "reduce",
  "refrigerator", "remember", "repair", "repeat", "reply", "report",
  "rest", "restaurant", "result", "return", "rice", "rich", "ride", "right",
  "ring", "rise", "river", "road", "rock", "role", "room", "round", "routine",
  "rule", "run", "sad", "safe", "sail", "salad", "sale", "salt", "same",
  "sand", "sandwich", "save", "say", "schedule", "school", "science",
  "scientist", "score", "screen", "sea", "search", "season", "seat",
  "second", "secret", "see", "seem", "sell", "send", "sense", "sentence",
  "separate", "serious", "serve", "service", "set", "seven", "several",
  "shake", "shape", "share", "sharp", "sheep", "sheet", "shelf", "shine",
  "ship", "shirt", "shoe", "shoot", "shop", "shopping", "short", "shot",
  "shoulder", "shout", "show", "shower", "shut", "shy", "sick", "side",
  "sight", "sign", "silent", "silly", "silver", "similar", "simple", "simply",
  "since", "sing", "singer", "single", "sink", "sister", "sit", "site",
  "situation", "six", "size", "skill", "skin", "skirt", "sky", "sleep",
  "slow", "slowly", "small", "smart", "smell", "smile", "smoke", "snow",
  "soap", "soccer", "social", "sock", "soft", "solve", "somebody", "someone",
  "something", "sometimes", "somewhere", "son", "song", "soon", "sorry",
  "sort", "sound", "soup", "south", "space", "speak", "speaker", "special",
  "speech", "speed", "spell", "spend", "sport", "spring", "square", "stage",
  "stairs", "stamp", "stand", "star", "start", "state", "station", "stay",
  "steal", "step", "stick", "still", "stomach", "stone", "stop", "store",
  "storm", "story", "straight", "strange", "street", "strong", "student",
  "study", "subject", "success", "successful", "sudden", "suddenly", "sugar",
  "suggest", "suit", "summer", "sun", "sunny", "supermarket", "support",
  "sure", "surprise", "surprised", "sweet", "swim", "swimming", "table",
  "take", "talk", "tall", "taste", "tea", "teach", "teacher", "team",
  "teenager", "telephone", "television", "tell", "temperature", "ten",
  "tennis", "terrible", "test", "text", "thank", "theater", "theatre",
  "then", "thick", "thin", "thing", "think", "third", "thirsty", "though",
  "thought", "thousand", "three", "throw", "ticket", "tidy", "tie", "tiger",
  "till", "time", "tired", "title", "today", "together", "toilet", "tomato",
  "tomorrow", "tonight", "tooth", "top", "topic", "total", "touch", "tour",
  "tourist", "towards", "towel", "tower", "town", "toy", "traffic", "train",
  "trainer", "travel", "tree", "trip", "trouble", "true", "trust", "try",
  "turn", "twice", "two", "type", "typical", "ugly", "umbrella", "uncle",
  "understand", "unhappy", "uniform", "unit", "university", "until", "unusual",
  "upset", "upstairs", "use", "useful", "usual", "usually", "vacation",
  "valley", "vegetable", "verb", "video", "view", "village", "visit",
  "visitor", "vocabulary", "voice", "wait", "waiter", "wake", "walk", "wall",
  "want", "war", "warm", "wash", "watch", "water", "way", "weak", "wear",
  "weather", "web", "website", "wedding", "week", "weekend", "weight",
  "welcome", "well", "west", "wet", "wheel", "while", "white", "whole",
  "wide", "wife", "wild", "win", "wind", "window", "windy", "wine", "wing",
  "winner", "winter", "wish", "woman", "women", "wonder", "wonderful",
  "wood", "wooden", "word", "work", "worker", "world", "worried", "worry",
  "worse", "worst", "worth", "write", "writer", "wrong", "yard", "year",
  "yellow", "yesterday", "young", "zero", "zoo"
]);

const B1_B2_WORDS = new Set([
  "academic", "access", "achieve", "achievement", "adapt", "adequate",
  "advantage", "affect", "afford", "alternative", "analysis", "analyze",
  "ancient", "announce", "anxiety", "apologize", "appeal", "approach",
  "appropriate", "approve", "argue", "argument", "arrange", "aspect",
  "assess", "assessment", "assist", "assistance", "associate", "assume",
  "atmosphere", "attempt", "attend", "attitude", "attract", "audience",
  "authority", "available", "average", "avoid", "aware", "awareness",
  "balance", "barrier", "behavior", "behaviour", "benefit", "brief",
  "budget", "capable", "capacity", "career", "category", "challenge",
  "challenging", "characteristic", "charity", "citizen", "claim", "climate",
  "collaborate", "collapse", "colleague", "combine", "comfort", "command",
  "comment", "commercial", "commit", "commitment", "communicate",
  "communication", "community", "competition", "competitive", "complain",
  "complaint", "complex", "concentrate", "concept", "concern", "conclude",
  "conclusion", "confidence", "confident", "confirm", "conflict", "confuse",
  "consequence", "consider", "considerable", "consist", "consistent",
  "constant", "construct", "consumer", "contact", "contain", "content",
  "context", "contrast", "contribute", "contribution", "convenient",
  "convince", "cooperate", "core", "corporate", "council", "create",
  "creative", "credit", "crime", "crisis", "critical", "criticize", "crucial",
  "curious", "current", "currently", "custom", "cycle", "damage", "data",
  "debate", "decade", "decline", "decrease", "defend", "define", "definite",
  "definitely", "delay", "deliver", "demand", "demonstrate", "deny",
  "depend", "dependent", "deserve", "despite", "destroy", "determine",
  "develop", "development", "device", "devote", "digital", "direct",
  "disadvantage", "disappear", "disappoint", "disaster", "discipline",
  "discover", "discovery", "display", "distance", "distinct", "distribute",
  "diverse", "diversity", "divide", "document", "domestic", "dominate",
  "donate", "doubt", "dramatic", "due", "duty", "dynamic", "economic",
  "economy", "edition", "editor", "educate", "effective", "effectively",
  "efficiency", "efficient", "effort", "element", "eliminate", "emerge",
  "emotion", "emotional", "emphasis", "emphasize", "employ", "employee",
  "employer", "employment", "enable", "encounter", "encourage", "enhance",
  "enormous", "ensure", "enterprise", "entertain", "enthusiasm", "entire",
  "environment", "environmental", "episode", "equipment", "equivalent",
  "error", "essential", "establish", "estimate", "evaluate", "eventually",
  "evidence", "evident", "evolve", "examine", "exceed", "exchange",
  "exclude", "exist", "existence", "expand", "expect", "expectation",
  "expense", "experiment", "expert", "explore", "export", "expose",
  "express", "extend", "extensive", "extent", "external", "extreme",
  "facility", "factor", "failure", "familiar", "feature", "federal",
  "feedback", "finance", "financial", "flexible", "fluent", "focus",
  "force", "formal", "former", "fortunate", "foundation", "framework",
  "freedom", "frequent", "frequently", "function", "fund", "fundamental",
  "furthermore", "gain", "generate", "generation", "global", "govern",
  "government", "gradual", "gradually", "graduate", "grant", "guarantee",
  "handle", "harmful", "highlight", "hire", "however", "ideal", "identify",
  "identity", "ignore", "illustrate", "impact", "implement", "imply",
  "import", "impose", "impress", "impression", "incident", "income",
  "increase", "increasingly", "independent", "indicate", "individual",
  "industry", "influence", "initial", "initiative", "injure", "injury",
  "inner", "innovation", "innovative", "input", "inquiry", "insight",
  "insist", "inspire", "instance", "instant", "institution", "instruct",
  "instruction", "instrument", "insurance", "integrate", "intelligence",
  "intelligent", "intend", "intense", "interact", "interaction", "internal",
  "interpret", "invest", "investigate", "investment", "involve", "issue",
  "justify", "knowledge", "labor", "labour", "lack", "landscape", "launch",
  "layer", "lecture", "legal", "leisure", "likely", "limit", "limitation",
  "link", "literature", "locate", "location", "logical", "maintain",
  "major", "majority", "manner", "manufacture", "material", "mature",
  "maximum", "means", "measure", "media", "medical", "medium", "mental",
  "mention", "method", "minor", "minority", "mission", "mode", "moderate",
  "monitor", "moral", "moreover", "motivate", "motivation", "movement",
  "multiple", "murder", "mutual", "mystery", "native", "negative",
  "negotiate", "network", "neutral", "nevertheless", "normal", "notion",
  "nuclear", "objective", "observe", "obtain", "obvious", "obviously",
  "occasion", "occur", "official", "operate", "operation", "opportunity",
  "oppose", "option", "organize", "origin", "original", "outcome", "output",
  "overall", "overcome", "overseas", "owe", "participate", "particular",
  "particularly", "passion", "pattern", "pause", "payment", "peak",
  "percent", "percentage", "perform", "performance", "permanent",
  "permission", "permit", "persuade", "phenomenon", "philosophy", "physical",
  "planet", "policy", "political", "politics", "pollute", "pollution",
  "population", "portion", "position", "positive", "possess", "potential",
  "poverty", "practical", "praise", "predict", "preference", "presence",
  "preserve", "pressure", "prevent", "previous", "primary", "principle",
  "priority", "privacy", "procedure", "process", "productive", "productivity",
  "profession", "professional", "profile", "profit", "progress", "promote",
  "proportion", "proposal", "propose", "prospect", "protect", "protection",
  "protein", "protest", "provide", "psychological", "psychology", "publish",
  "purchase", "pursue", "quality", "quantity", "quote", "range", "rapid",
  "rapidly", "rare", "rarely", "rate", "rather", "react", "reaction",
  "realistic", "reality", "reasonable", "recall", "recognize", "recommend",
  "recover", "reduce", "reduction", "refer", "reference", "reflect",
  "reform", "refuse", "regard", "region", "regional", "register", "regret",
  "regular", "regularly", "regulate", "regulation", "reject", "relate",
  "relation", "relationship", "relative", "relatively", "relax", "release",
  "relevant", "reliable", "relief", "rely", "remain", "remark", "remind",
  "remote", "remove", "replace", "represent", "request", "require",
  "requirement", "research", "reserve", "resident", "resist", "resolve",
  "resource", "respect", "respond", "response", "responsibility",
  "responsible", "restrict", "retain", "retire", "reveal", "revenue",
  "review", "revise", "revolution", "reward", "rhythm", "risk", "route",
  "rural", "salary", "sample", "satisfy", "scale", "scan", "scene",
  "schedule", "scheme", "scientific", "scope", "section", "sector",
  "secure", "security", "seek", "select", "selection", "senior", "sensitive",
  "sequence", "series", "session", "settle", "severe", "shape", "shift",
  "shortage", "signal", "significant", "significantly", "similar",
  "similarity", "site", "slightly", "society", "software", "solution",
  "source", "specific", "specifically", "specify", "sphere", "spirit",
  "stable", "staff", "standard", "status", "steady", "strategy", "strength",
  "stress", "strict", "structure", "struggle", "style", "submit",
  "substance", "succeed", "sufficient", "summary", "supply", "suppose",
  "surface", "survey", "survive", "suspect", "sustain", "sustainable",
  "symbol", "symptom", "system", "target", "task", "technique",
  "technology", "temporary", "tend", "tendency", "tension", "term",
  "theme", "theory", "therefore", "threat", "throughout", "thus", "tone",
  "tradition", "traditional", "transfer", "transform", "transition",
  "translate", "transport", "trend", "trigger", "ultimate", "undergo",
  "unique", "urban", "urgent", "utility", "valid", "value", "variety",
  "various", "vary", "vehicle", "version", "via", "victim", "virtual",
  "visible", "vision", "visual", "vital", "volume", "volunteer", "vote",
  "wealth", "welfare", "whereas", "widespread", "willing", "witness"
]);

const B2_PLUS_WORDS = new Set([
  "abundant", "accelerate", "accommodate", "accomplish", "accumulate",
  "accurate", "acknowledge", "acquire", "acquisition", "adjacent", "adjust",
  "administer", "advocate", "aesthetic", "aggregate", "alleviate", "allocate",
  "ambiguous", "ameliorate", "amplify", "analogous", "anonymous", "anticipate",
  "apparatus", "arbitrary", "articulate", "ascertain", "assemble", "assert",
  "attain", "attribute", "authentic", "autonomous", "bias", "bolster",
  "catalyst", "cease", "coherent", "coincide", "collaborative", "commence",
  "compatible", "compelling", "compensate", "compile", "complement",
  "comply", "comprehensive", "comprise", "conceive", "concur", "conducive",
  "confer", "confine", "conform", "confront", "consolidate", "constitute",
  "constrain", "constraint", "consult", "contemporary", "contend",
  "contradict", "controversial", "controversy", "converge", "converse",
  "convey", "correlate", "corroborate", "credibility", "credible",
  "criteria", "criterion", "cultivate", "cumulative", "curriculum",
  "decisive", "deduce", "deficient", "deliberate", "delineate", "denote",
  "depict", "deplete", "derive", "deteriorate", "detrimental", "deviate",
  "devise", "dichotomy", "differentiate", "diminish", "discourse",
  "discrepancy", "discrete", "disseminate", "distort", "diverge", "domain",
  "dominant", "durable", "dynamic", "dynamics", "eclectic", "elaborate",
  "elicit", "eloquent", "emulate", "encompass", "endeavor", "endeavour",
  "endorse", "endure", "enhance", "enlighten", "entity", "empirical",
  "ephemeral", "equilibrium", "equitable", "eradicate", "erode", "erratic",
  "escalate", "ethics", "ethical", "evade", "exacerbate", "exaggerate",
  "excerpt", "exemplify", "exhaustive", "exhibit", "expedite", "explicit",
  "exploit", "exponential", "extrapolate", "facilitate", "feasible",
  "fluctuate", "formulate", "foster", "fragment", "frivolous", "frugal",
  "futile", "gauge", "genuine", "hierarchy", "hinder", "homogeneous",
  "hypothesis", "hypothetical", "ideology", "immense", "imminent",
  "impartial", "imperative", "implication", "implicit", "incentive",
  "incidence", "incline", "incoherent", "incompatible", "incorporate",
  "indispensable", "induce", "inevitable", "inevitably", "infer",
  "inference", "infrastructure", "inherent", "inhibit", "initiate",
  "integral", "integrity", "intensify", "intrinsic", "intuitive",
  "invariably", "invoke", "irony", "irrelevant", "isolate", "jeopardize",
  "juxtapose", "latent", "legitimate", "lenient", "leverage", "lucrative",
  "magnitude", "manifest", "manipulate", "marginal", "mediate",
  "methodology", "meticulous", "migrate", "minimal", "minimize", "mitigate",
  "modify", "monopoly", "mundane", "negate", "negligible", "norm",
  "notwithstanding", "nuance", "obscure", "obsolete", "offset", "omission",
  "optimal", "optimize", "orient", "paradigm", "paradox", "parallel",
  "parameter", "partial", "passive", "perceive", "perception", "perpetuate",
  "persist", "persistent", "perspective", "pertinent", "pervasive",
  "plausible", "polarize", "pragmatic", "precede", "precedent", "precise",
  "preclude", "predominant", "preliminary", "premise", "prevalent",
  "profound", "prohibit", "proliferate", "prominent", "propagate",
  "prospective", "provoke", "prudent", "qualitative", "quantify",
  "quantitative", "radical", "ramification", "rational", "reconcile",
  "redundant", "refine", "refrain", "refute", "reinforce", "reluctant",
  "remedy", "render", "repercussion", "replicate", "resilient", "resolve",
  "respective", "restore", "restrain", "resume", "retain", "retrieve",
  "rhetoric", "rigorous", "robust", "sanction", "saturate", "scarce",
  "scarcity", "scrutinize", "skeptical", "sophisticated", "speculate",
  "spontaneous", "stabilize", "stagnant", "stereotype", "stimulate",
  "stipulate", "stringent", "subordinate", "subsequent", "subsequently",
  "subsidy", "substantial", "substantiate", "subtle", "successor",
  "suffice", "superficial", "supplement", "suppress", "surpass",
  "susceptible", "synthesize", "tangible", "tedious", "tentative",
  "terminate", "theoretical", "threshold", "tolerate", "trait",
  "transcend", "transient", "transparent", "trivial", "ubiquitous",
  "unanimous", "underlie", "underlying", "undermine", "unprecedented",
  "unravel", "uphold", "utilize", "validate", "validity", "variable",
  "verify", "versatile", "viable", "vicinity", "vigorous", "vulnerable",
  "warrant", "yield"
]);

const LEVEL_RANK = {
  "A1-A2": 1,
  "B1-B2": 2,
  "B2+": 3
};

function stemCandidates(word) {
  const list = [word];
  if (word.endsWith("ies") && word.length > 4) list.push(word.slice(0, -3) + "y");
  if (word.endsWith("ied") && word.length > 4) list.push(word.slice(0, -3) + "y");
  if (word.endsWith("es") && word.length > 4) list.push(word.slice(0, -2));
  if (word.endsWith("s") && word.length > 3) list.push(word.slice(0, -1));
  if (word.endsWith("ing") && word.length > 5) {
    const base = word.slice(0, -3);
    list.push(base, base + "e");
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      list.push(base.slice(0, -1));
    }
  }
  if (word.endsWith("ed") && word.length > 4) {
    const base = word.slice(0, -2);
    list.push(base, base + "e");
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      list.push(base.slice(0, -1));
    }
  }
  if (word.endsWith("ly") && word.length > 4) list.push(word.slice(0, -2));
  if (word.endsWith("er") && word.length > 4) list.push(word.slice(0, -2), word.slice(0, -1));
  if (word.endsWith("est") && word.length > 5) list.push(word.slice(0, -3), word.slice(0, -2));
  return list;
}

export function classifyWordLevel(rawWord, bankVocabMap = new Map(), userVocabMap = new Map()) {
  const clean = String(rawWord || "").toLowerCase().replace(/^[^a-z]+|[^a-z-]+$/g, "");
  if (!clean || clean.length < 2) return null;
  if (STOP_WORDS.has(clean)) return "A1-A2";

  const candidates = stemCandidates(clean);

  for (const w of candidates) {
    const u = userVocabMap.get(w);
    if (u?.level && LEVEL_RANK[u.level]) return u.level;
    const b = bankVocabMap.get(w);
    if (b?.level && LEVEL_RANK[b.level]) return b.level;
  }

  for (const w of candidates) {
    if (A1_A2_WORDS.has(w)) return "A1-A2";
  }
  for (const w of candidates) {
    if (B1_B2_WORDS.has(w)) return "B1-B2";
  }
  for (const w of candidates) {
    if (B2_PLUS_WORDS.has(w)) return "B2+";
  }

  // Heuristic hình thái học cho từ chưa có trong danh sách lõi
  if (/(?:ology|ization|isation|ability|ibility|ousness|tiveness|fulness)$/i.test(clean) || clean.length >= 11) {
    return "B2+";
  }
  if (/(?:tion|sion|ment|ence|ance|ity|ive|ous|able|ible|ize|ise|ward|ship)$/i.test(clean) || clean.length >= 8) {
    return "B1-B2";
  }
  return "A1-A2";
}

const GRAMMAR_RULES = [
  {
    id: "passive",
    label: "Câu bị động",
    hint: "Cấu trúc be + V3/ed (nhấn mạnh đối tượng chịu tác động).",
    regex: /\b(?:am|is|are|was|were|be|been|being)\s+(?:[a-z]+ed|written|spoken|taken|given|made|done|known|seen|shown|built|found|held|kept|sent|taught|told|chosen|broken|driven|paid|sold|read|put|set)\b/i
  },
  {
    id: "perfect",
    label: "Thì hoàn thành",
    hint: "Cấu trúc have/has/had + V3/ed (diễn tả hành động đã hoàn tất hoặc kéo dài đến mốc thời gian).",
    regex: /\b(?:have|has|had)\s+(?:been|never\s+been|already\s+[a-z]+ed|[a-z]+ed|written|spoken|taken|given|made|done|known|seen|shown|built|found|gone|come|kept|chosen)\b/i
  },
  {
    id: "conditional",
    label: "Câu điều kiện",
    hint: "Mệnh đề giả định với If + will/would/could/might.",
    regex: /\bif\b[^.!?]{3,90}\b(?:will|would|could|might|won't|wouldn't)\b/i
  },
  {
    id: "relative",
    label: "Mệnh đề quan hệ",
    hint: "Dùng đại từ quan hệ (which / who / whom / whose / where) để bổ nghĩa cho danh từ đứng trước.",
    regex: /\b(?:which|who|whom|whose|where)\b/i
  },
  {
    id: "contrast",
    label: "Liên từ đối lập",
    hint: "Diễn tả ý tương phản hoặc nhượng bộ (however, although, despite, nevertheless...).",
    regex: /\b(?:however|although|though|even\s+though|nevertheless|nonetheless|whereas|despite|in\s+spite\s+of)\b/i
  },
  {
    id: "cause_effect",
    label: "Nguyên nhân — Kết quả",
    hint: "Nối ý nguyên nhân hoặc hệ quả (therefore, because, consequently, due to, thereby...).",
    regex: /\b(?:therefore|consequently|because|since|due\s+to|as\s+a\s+result|thereby|thus)\b/i
  },
  {
    id: "modal",
    label: "Động từ khuyết thiếu",
    hint: "Modal verbs (must / should / could / might / ought to) diễn tả khả năng, lời khuyên hoặc bắt buộc.",
    regex: /\b(?:should|must|might|could|ought\s+to|have\s+to|need\s+to)\s+[a-z]{2,}\b/i
  },
  {
    id: "comparison",
    label: "Cấu trúc so sánh",
    hint: "So sánh hơn / so sánh nhất (more ... than, -er than, the most ...).",
    regex: /\b(?:more\s+[a-z]{4,}\s+than|the\s+most\s+[a-z]{3,}|[a-z]{3,}er\s+than)\b/i
  }
];

export function detectGrammarAnnotations(text) {
  const clean = String(text || "").trim();
  if (!clean) return [];
  const notes = [];
  for (const rule of GRAMMAR_RULES) {
    if (rule.regex.test(clean)) {
      notes.push({ id: rule.id, label: rule.label, hint: rule.hint });
    }
  }
  return notes;
}

export function extractDeckQuestionBlocks(deck) {
  const questions = Array.isArray(deck?.questions) ? deck.questions : [];
  return questions.map((q, idx) => {
    const prompt = String(q.prompt || "").trim();
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o || "").trim()).filter(Boolean) : [];
    const explain = String(q.explanation || "").trim();
    const combinedText = [prompt, ...options].join(" ");
    return {
      index: idx + 1,
      type: q.type || "short_answer",
      prompt,
      options,
      answer: String(q.answer || "").trim(),
      explanation: explain,
      combinedText
    };
  });
}

export function analyzeEnglishContent({
  blocks = [],
  targetLevel = "ALL",
  bankVocab = [],
  userVocab = []
}) {
  const bankVocabMap = new Map(
    (bankVocab || []).map((v) => [String(v.word || "").toLowerCase(), v])
  );
  const userVocabMap = new Map(
    (userVocab || []).map((v) => [String(v.word || "").toLowerCase(), v])
  );

  // Khi người dùng chọn "ALL", lấy chuẩn so sánh từ B1-B2 trở lên để gợi ý từ nâng cao
  const effectiveTarget = LEVEL_RANK[targetLevel] ? targetLevel : "A1-A2";
  const targetRank = LEVEL_RANK[effectiveTarget];

  const levelCounts = { "A1-A2": 0, "B1-B2": 0, "B2+": 0 };
  const wordFreq = new Map();
  let totalWordTokens = 0;
  let sentenceCount = 0;

  const findNotebookEntry = (word) => {
    const lower = word.toLowerCase();
    for (const c of stemCandidates(lower)) {
      if (userVocabMap.has(c)) return userVocabMap.get(c);
    }
    return null;
  };

  const annotatedBlocks = blocks.map((blk) => {
    const textForGrammar = blk.combinedText || blk.prompt || "";
    const grammarNotes = detectGrammarAnnotations(textForGrammar);

    const sentences = textForGrammar.split(/[.!?]+/).filter((s) => s.trim().length > 2);
    sentenceCount += Math.max(1, sentences.length);

    const matches = textForGrammar.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || [];
    matches.forEach((raw) => {
      const lower = raw.toLowerCase().replace(/^['-]+|['-]+$/g, "");
      if (!lower || lower.length < 2) return;
      totalWordTokens++;
      if (STOP_WORDS.has(lower)) return;

      const lvl = classifyWordLevel(lower, bankVocabMap, userVocabMap) || "A1-A2";
      if (!wordFreq.has(lower)) {
        wordFreq.set(lower, {
          word: lower,
          level: lvl,
          count: 0,
          context: blk.prompt || textForGrammar,
          notebook: findNotebookEntry(lower)
        });
      }
      wordFreq.get(lower).count += 1;
    });

    return {
      ...blk,
      grammarNotes
    };
  });

  const uniqueEntries = Array.from(wordFreq.values());
  uniqueEntries.forEach((entry) => {
    levelCounts[entry.level] = (levelCounts[entry.level] || 0) + 1;
  });

  const totalUniqueContent = uniqueEntries.length;
  const aboveTargetEntries = uniqueEntries.filter((e) => {
    const r = LEVEL_RANK[e.level] || 1;
    const isMastered = e.notebook?.status === "mastered";
    return !isMastered && r > targetRank;
  });

  // Nếu chọn B2+, vẫn trích ra các từ B2+ chưa thuộc để người dùng ôn
  const challengingWords = (
    targetLevel === "B2+"
      ? uniqueEntries.filter((e) => e.level === "B2+" && e.notebook?.status !== "mastered")
      : aboveTargetEntries
  ).sort((a, b) => {
    const rankDiff = (LEVEL_RANK[b.level] || 1) - (LEVEL_RANK[a.level] || 1);
    if (rankDiff !== 0) return rankDiff;
    return b.count - a.count;
  });

  const harderCount = levelCounts["B1-B2"] + levelCounts["B2+"];
  const harderRatio = totalUniqueContent > 0 ? Math.round((harderCount / totalUniqueContent) * 100) : 0;
  const aboveRatio = totalUniqueContent > 0 ? Math.round((aboveTargetEntries.length / totalUniqueContent) * 100) : 0;

  let fitLabel = "Phù hợp trình độ";
  let fitTone = "ok";
  let fitDesc = `Đề có tỷ lệ từ vựng khá cân đối so với mức ${targetLevel === "ALL" ? "tổng hợp" : targetLevel}.`;

  if (totalUniqueContent === 0) {
    fitLabel = "Chưa đủ dữ liệu tiếng Anh";
    fitTone = "warn";
    fitDesc = "Nội dung hiện có quá ít từ tiếng Anh để đánh giá cấp độ.";
  } else if (targetLevel !== "B2+" && aboveRatio >= 28) {
    fitLabel = "Thử thách cao";
    fitTone = "hard";
    fitDesc = `Có ${aboveTargetEntries.length} từ (${aboveRatio}% từ vựng nội dung) vượt mức ${targetLevel}. Nên xem trước danh sách từ nổi bật bên dưới.`;
  } else if (targetLevel !== "B2+" && aboveRatio >= 12) {
    fitLabel = "Hơi nâng cao nhẹ";
    fitTone = "warn";
    fitDesc = `Có ${aboveTargetEntries.length} từ (${aboveRatio}%) ở mức cao hơn ${targetLevel} — rất tốt để mở rộng vốn từ.`;
  } else if (targetLevel === "B2+" && levelCounts["B2+"] < 3) {
    fitLabel = "Nhẹ hơn mức B2+";
    fitTone = "ok";
    fitDesc = "Đề chủ yếu dùng từ vựng cơ bản đến trung cấp (A1–B2), phù hợp để làm nhanh hoặc luyện tốc độ.";
  }

  return {
    stats: {
      blockCount: blocks.length,
      totalWordTokens,
      uniqueContentWords: totalUniqueContent,
      avgWordsPerSentence: Math.round(totalWordTokens / Math.max(1, sentenceCount)),
      levelCounts,
      harderRatio,
      aboveRatio,
      fitLabel,
      fitTone,
      fitDesc
    },
    challengingWords: challengingWords.slice(0, 24),
    annotatedBlocks,
    classifyToken: (rawToken) => {
      const clean = String(rawToken || "").toLowerCase().replace(/^['-]+|['-]+$/g, "");
      if (!clean || clean.length < 2 || STOP_WORDS.has(clean)) return { kind: "normal" };
      const nb = findNotebookEntry(clean);
      if (nb?.status === "mastered") return { kind: "mastered", level: nb.level || "A1-A2", nb };
      if (nb) return { kind: "learning", level: nb.level || "A1-A2", nb };

      const lvl = classifyWordLevel(clean, bankVocabMap, userVocabMap) || "A1-A2";
      const rank = LEVEL_RANK[lvl] || 1;
      if ((targetLevel === "B2+" && lvl === "B2+") || (targetLevel !== "B2+" && rank > targetRank)) {
        return { kind: "hard", level: lvl };
      }
      return { kind: "normal", level: lvl };
    }
  };
}
