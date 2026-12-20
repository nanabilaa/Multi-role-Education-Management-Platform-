import vm from 'node:vm'

export type ParsedQuizQuestion = {
  number: number
  question: string
  correctAnswer: string
}

/**
 * Mengekstrak array `questions` dari HTML kuis untuk melengkapi rincian soal
 * yang dijawab benar pada pengerjaan yang hanya menyimpan daftar `mistakes`.
 */
export function extractQuestionsFromHtml(html: string): ParsedQuizQuestion[] {
  if (!html) return []

  const match = html.match(/(?:const|let|var)\s+questions\s*=\s*\[/)
  if (!match || match.index === undefined) return []

  const startIdx = html.indexOf('[', match.index)
  if (startIdx === -1) return []

  let depth = 0
  let inString: string | null = null
  let escaped = false
  let endIdx = -1

  for (let i = startIdx; i < html.length; i += 1) {
    const ch = html[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (inString) {
      if (ch === '\\') {
        escaped = true
      } else if (ch === inString) {
        inString = null
      }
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
        endIdx = i
        break
      }
    }
  }

  if (endIdx === -1) return []
  const arrayLiteral = html.slice(startIdx, endIdx + 1)
  if (arrayLiteral.length > 500_000) return []

  try {
    const parsed = vm.runInNewContext(`(${arrayLiteral})`, Object.create(null), {
      timeout: 50,
    })
    if (!Array.isArray(parsed)) return []

    return parsed.map((item: any, idx: number) => {
      const questionText = String(
        item?.q ?? item?.question ?? item?.pertanyaan ?? item?.text ?? ''
      ).trim()
      const choices = Array.isArray(item?.choices)
        ? item.choices
        : Array.isArray(item?.options)
          ? item.options
          : null

      let correctAnswer = ''
      if (choices && typeof item?.answer === 'number' && choices[item.answer] !== undefined) {
        correctAnswer = String(choices[item.answer])
      } else if (choices && typeof item?.correctIndex === 'number' && choices[item.correctIndex] !== undefined) {
        correctAnswer = String(choices[item.correctIndex])
      } else if (item?.correct_answer !== undefined) {
        correctAnswer = String(item.correct_answer)
      } else if (item?.correctAnswer !== undefined) {
        correctAnswer = String(item.correctAnswer)
      } else if (item?.answer !== undefined && typeof item.answer === 'string') {
        correctAnswer = item.answer
      }

      return {
        number: idx + 1,
        question: questionText,
        correctAnswer,
      }
    })
  } catch {
    return []
  }
}
