// Adapts real UniqueTV API responses to the internal format screens consume.
// Field names come from both the extracted APK strings and common IPTV middleware patterns.

function str(v) { return v != null ? String(v) : ''; }
function num(v) { return Number(v) || 0; }
function arr(v) { return Array.isArray(v) ? v : []; }
function pick(obj) {
  for (var i = 1; i < arguments.length; i++) {
    var k = arguments[i];
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return undefined;
}

// --- Programs / EPG ---
function normalizeProgram(p) {
  if (!p) return null;
  return {
    title: str(pick(p, 'programName','title','name','epgTitle','episodeName') || ''),
    start: num(pick(p, 'startTime','start_time','beginTime','start') || 0),
    end:   num(pick(p, 'endTime','end_time','stopTime','end') || 0),
  };
}

// --- Live channel ---
function normalizeChannel(c) {
  if (!c) return null;
  var progs = arr(pick(c, 'programs','program','epgList','epgInfoList') || []).map(normalizeProgram).filter(Boolean);
  return {
    id:      str(pick(c, 'channelId','id','channel_id') || num(pick(c, 'channelNum','chNum','num') || 0)),
    chNum:   num(pick(c, 'channelNum','chNum','num','channelNo','sort') || 0),
    name:    str(pick(c, 'channelName','name','title','cname') || ''),
    logo:    str(pick(c, 'logoUrl','logo','iconUrl','picUrl','imgUrl','channelIcon','channelLogo') || ''),
    programs: progs,
  };
}

// --- Group of live channels ---
function normalizeGroup(g) {
  if (!g) return null;
  var chs = arr(pick(g, 'channels','channel','channelList','list','items') || []).map(normalizeChannel);
  return {
    name: str(pick(g, 'groupName','name','categoryName','title','typeName') || ''),
    channels: chs,
  };
}

// getLiveData — data may be array or wrapped
export function normalizeLiveData(data) {
  if (!Array.isArray(data)) {
    data = arr(data && pick(data, 'groups','groupList','list','data') || []);
  }
  return data.map(normalizeGroup);
}

// --- VOD item ---
export function normalizeItem(v) {
  if (!v) return null;
  return {
    id:          str(pick(v, 'id','itemId','vodId','resourceId','content_id') || ''),
    name:        str(pick(v, 'name','title','vodName','resourceName','content_name') || ''),
    coverUrl:    str(pick(v, 'coverUrl','poster','cover','picUrl','imgUrl','resourcePic','smallPicUrl') || ''),
    backdropUrl: str(pick(v, 'backdropUrl','backdrop','bgUrl','largePicUrl','bigPicUrl') || ''),
    score:       str(pick(v, 'score','rating','rate','imdbScore') || ''),
    year:        str(pick(v, 'year','publishYear','releaseYear','releaseDate','pubDate') || ''),
    genre:       str(pick(v, 'genre','category','genreName','categoryName','typeName','style') || ''),
    duration:    str(pick(v, 'duration','totalTime','length','runTime') || ''),
    description: str(pick(v, 'description','desc','intro','summary','plot','story') || ''),
    totalSets:   num(pick(v, 'totalSets','episodeCount','episodes','sets') || 1),
    type:        num(pick(v, 'type','vodType','resourceType') || 1),
  };
}

// getHome — data wraps columns/rows
export function normalizeHomeData(data) {
  if (!data) return { rows: [] };
  // already in internal format (from mock)
  if (Array.isArray(data.rows)) {
    return { rows: data.rows.map(function(row) {
      return {
        name: str(row.name || row.title || ''),
        items: arr(row.items || []).map(normalizeItem),
      };
    })};
  }
  var cols = arr(pick(data, 'columnList','columns','column','rows','list') || []);
  return {
    rows: cols.map(function(col) {
      return {
        name: str(pick(col, 'columnName','name','title','categoryName') || ''),
        items: arr(pick(col, 'items','item','list','vodList','resourceList','contentList') || []).map(normalizeItem),
      };
    }),
  };
}
