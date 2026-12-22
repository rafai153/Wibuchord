declare module 'kuroshiro' {
  export default class Kuroshiro {
    init(analyzer: { init: () => Promise<void>; parse: (text: string) => Promise<unknown[]> }): Promise<void>
    convert(str: string, options?: { to?: 'hiragana' | 'katakana' | 'romaji'; mode?: 'normal' | 'spaced' | 'okurigana' | 'furigana'; romajiSystem?: 'nippon' | 'passport' | 'hepburn' }): Promise<string>
  }
}

declare module 'kuroshiro-analyzer-kuromoji' {
  export default class KuromojiAnalyzer {
    constructor(options: { dictPath: string })
    init(): Promise<void>
    parse(text: string): Promise<unknown[]>
  }
}

declare module 'kuroshiro/analyzer/kuromoji' {
  const _default: unknown
  export default _default
}