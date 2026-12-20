import vm from 'node:vm'

export type ParsedQuizQuestion = {
  number: number
  question: string
  correctAnswer: string
}

function stripHtmlTags(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function extractBalancedArray(source: string, startIdx: number): string | null {
  let depth = 0
  let inString: string | null = null
  let inLineComment = false
  let inBlockComment = false
  let escaped = false

  for (let i = startIdx; i < source.length; i += 1) {
    const ch = source[i]
    const next = source[i + 1]

    if (inLineComment) {
      if (ch === '\n' || ch === '\r') inLineComment = false
      continue
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false
        i += 1
      }
      continue
    }
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === inString) {
        inString = null
      }
      continue
    }

    if (ch === '/' && next === '/') {
      inLineComment = true
      i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true
      i += 1
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch
      continue
    }
    if (ch === '[') depth += 1
    else if (ch === ']') {
      depth -= 1
      if (depth === 0) {
        return source.slice(startIdx, i + 1)
      }
    }
  }
  return null
}

function parseQuestionsArrayLiteral(arrayLiteral: string): ParsedQuizQuestion[] {
  if (!arrayLiteral || arrayLiteral.length > 500_000) return []

  try {
    const parsed = vm.runInNewContext(`(${arrayLiteral})`, Object.create(null), {
      timeout: 50,
    })
    if (!Array.isArray(parsed) || parsed.length === 0) return []

    const mapped = parsed.map((item: any, idx: number) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null

      const rawQuestion =
        item.q ?? item.question ?? item.pertanyaan ?? item.soal ?? item.text ?? item.prompt
      if (rawQuestion === undefined || rawQuestion === null) return null

      const questionText = stripHtmlTags(String(rawQuestion))
      if (!questionText) return null

      const choices = Array.isArray(item.choices)
        ? item.choices
        : Array.isArray(item.options)
          ? item.options
          : Array.isArray(item.pilihan)
            ? item.pilihan
            : Array.isArray(item.opsi)
              ? item.opsi
              : Array.isArray(item.answers)
                ? item.answers
                : null

      let correctAnswer = ''
      const rawIndex =
        typeof item.answer === 'number'
          ? item.answer
          : typeof item.correctIndex === 'number'
            ? item.correctIndex
            : typeof item.correct_index === 'number'
              ? item.correct_index
              : typeof item.answerIndex === 'number'
                ? item.answerIndex
                : typeof item.correct === 'number'
                  ? item.correct
                  : null

      if (choices && rawIndex !== null && choices[rawIndex] !== undefined) {
        correctAnswer = stripHtmlTags(String(choices[rawIndex]))
      } else if (item.correct_answer !== undefined) {
        correctAnswer = stripHtmlTags(String(item.correct_answer))
      } else if (item.correctAnswer !== undefined) {
        correctAnswer = stripHtmlTags(String(item.correctAnswer))
      } else if (item.kunci !== undefined) {
        if (choices && typeof item.kunci === 'number' && choices[item.kunci] !== undefined) {
          correctAnswer = stripHtmlTags(String(choices[item.kunci]))
        } else {
          correctAnswer = stripHtmlTags(String(item.kunci))
        }
      } else if (typeof item.answer === 'string') {
        correctAnswer = stripHtmlTags(item.answer)
      } else if (typeof item.correct === 'string') {
        correctAnswer = stripHtmlTags(item.correct)
      }

      return {
        number: idx + 1,
        question: questionText,
        correctAnswer,
      }
    })

    const valid = mapped.filter((x): x is ParsedQuizQuestion => x !== null)
    return valid.length === parsed.length ? valid : []
  } catch {
    return []
  }
}

/**
 * Mengekstrak array soal dari HTML kuis untuk melengkapi rincian soal
 * yang dijawab benar pada pengerjaan yang hanya menyimpan daftar `mistakes`.
 */
export function extractQuestionsFromHtml(html: string): ParsedQuizQuestion[] {
  if (!html) return []

  const priorityPattern =
    /(?:(?:const|let|var)\s+|window\.)?(?:questions|QUESTION_BANK|questionBank|question_bank|questionsBank|quizQuestions|quizData|bankSoal|dataSoal|soal|items|quiz)\s*=\s*\[/gi

  let match: RegExpExecArray | null
  while ((match = priorityPattern.exec(html)) !== null) {
    const startIdx = html.indexOf('[', match.index)
    if (startIdx === -1) continue
    const literal = extractBalancedArray(html, startIdx)
    if (!literal) continue
    const parsed = parseQuestionsArrayLiteral(literal)
    if (parsed.length > 0) return parsed
  }

  // Fallback: pindai semua deklarasi array di HTML jika nama variabelnya berbeda.
  const anyArrayPattern = /(?:(?:const|let|var)\s+|window\.)[a-zA-Z0-9_$]+\s*=\s*\[/g
  while ((match = anyArrayPattern.exec(html)) !== null) {
    const startIdx = html.indexOf('[', match.index)
    if (startIdx === -1) continue
    const literal = extractBalancedArray(html, startIdx)
    if (!literal) continue
    const parsed = parseQuestionsArrayLiteral(literal)
    if (parsed.length > 0) return parsed
  }

  return []
}
