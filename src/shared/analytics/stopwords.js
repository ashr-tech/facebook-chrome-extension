const ENGLISH = [
  'a', 'about', 'above', 'after', 'again', 'all', 'also', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'because',
  'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing', 'done',
  'down', 'during', 'each', 'even', 'ever', 'every', 'few', 'for', 'from', 'further', 'get', 'got', 'had', 'has', 'have',
  'having', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'im', 'in', 'into', 'is', 'it', 'its', 'just',
  'let', 'like', 'make', 'many', 'me', 'more', 'most', 'much', 'my', 'no', 'nor', 'not', 'now', 'of', 'off', 'oh', 'ok',
  'okay', 'on', 'once', 'one', 'only', 'or', 'other', 'our', 'out', 'over', 'own', 'please', 'really', 'same', 'see', 'she',
  'should', 'so', 'some', 'still', 'such', 'than', 'that', 'thats', 'the', 'their', 'them', 'then', 'there', 'these', 'they',
  'thing', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'us', 'very', 'was', 'way', 'we', 'well', 'were',
  'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'yes', 'yet', 'you', 'your',
  'yours', 'dont', 'didnt', 'doesnt', 'isnt', 'cant', 'wont', 'ive', 'youre', 'thanks', 'thank',
];

const INDONESIAN = [
  'ada', 'adalah', 'agar', 'aja', 'akan', 'aku', 'anda', 'apa', 'apakah', 'atau', 'bagi', 'bahwa', 'banget', 'banyak',
  'baru', 'beberapa', 'begitu', 'belum', 'benar', 'bisa', 'boleh', 'buat', 'bukan', 'cuma', 'dalam', 'dan', 'dari',
  'dengan', 'deh', 'dgn', 'di', 'dia', 'dong', 'dulu', 'enggak', 'gak', 'ga', 'gan', 'gimana', 'gitu', 'hal', 'hanya',
  'harus', 'ini', 'itu', 'iya', 'jadi', 'jangan', 'juga', 'kak', 'kalau', 'kalo', 'kami', 'kamu', 'kan', 'karena', 'karna',
  'ke', 'kenapa', 'kita', 'kok', 'lagi', 'lah', 'lain', 'lebih', 'masih', 'mau', 'mereka', 'min', 'mungkin', 'nah', 'nanti',
  'nggak', 'ngga', 'nya', 'oleh', 'pada', 'para', 'pun', 'saja', 'sama', 'sampai', 'sangat', 'saya', 'sebagai', 'sedang',
  'sih', 'semua', 'sendiri', 'seperti', 'sudah', 'supaya', 'tak', 'tapi', 'telah', 'tentang', 'tersebut', 'tetapi', 'tidak',
  'tdk', 'udah', 'untuk', 'utk', 'ya', 'yah', 'yang', 'yg', 'sdh', 'klo', 'trs', 'terus', 'jg', 'aj', 'bgt', 'mas', 'mbak',
  'bang', 'pak', 'bu', 'om', 'terima', 'kasih', 'makasih', 'thx',
];

export const STOPWORDS = new Set([...ENGLISH, ...INDONESIAN]);
