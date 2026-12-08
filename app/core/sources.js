// The plugin registry. Adding a data source = writing one plugin file and listing it here.
//
// A plugin is a plain object:
//   id, label                 identity
//   match(fileName)           recognise the export by its file name
//   sniff(text, fileName)     ...or by its content
//   parse(text, fileName)     raw export -> parsed records
//   empty(), merge(store, p)  how several files of the same source combine
//   years(store), count(store)
//   analyze(store, year)      -> stats for one year (plain data, safe to post between threads)
//   summary(stats), slides(stats)   -> what the overview and the story show
import line from "../plugins/line.js";
import spotify from "../plugins/spotify.js";
import youtube from "../plugins/youtube.js";

export const SOURCES = [youtube, line, spotify];

export const byId = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

export function detect(fileName, text) {
  return SOURCES.find((s) => s.match(fileName)) || SOURCES.find((s) => s.sniff(text, fileName)) || null;
}

export function wanted(fileName) {
  return SOURCES.some((s) => s.match(fileName));
}
