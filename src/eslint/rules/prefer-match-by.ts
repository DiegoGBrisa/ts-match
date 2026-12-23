import {
  classifyMatcherRootCall,
  collectMatcherChain,
  createImportedMatchers,
  extractStaticMemberPath,
  getAstChild,
  getAstNodeArray,
  getStaticPropertyName,
  recordTsMatchImport,
  SKILL_POINTER,
  type MatcherKind,
} from '../ast.js'
import type { TsMatchAstNode, TsMatchRuleModule } from '../types.js'

const MIN_DISCRIMINANT_BRANCHES = 2
const MIN_WITH_ARGUMENTS = 2

function extractSingleLiteralKey(pattern: TsMatchAstNode) {
  if (pattern.type !== 'ObjectExpression') return undefined
  const properties = getAstNodeArray(pattern, 'properties')
  if (properties.length !== 1) return undefined

  const property = properties[0]
  if (!property || property.type !== 'Property' || property.shorthand === true || property.method === true) {
    return undefined
  }

  const keyName = getStaticPropertyName(getAstChild(property, 'key'), property.computed === true)
  if (!keyName) return undefined

  const value = getAstChild(property, 'value')
  if (!value || value.type !== 'Literal') return undefined
  const literal = value.value
  if (typeof literal !== 'string' && typeof literal !== 'number' && typeof literal !== 'boolean') return undefined
  return keyName
}

function findSharedDiscriminantKey(
  steps: readonly { readonly methodName: string; readonly argumentsList: readonly TsMatchAstNode[] }[],
) {
  let sharedKey: string | undefined
  let branchCount = 0

  for (const step of steps) {
    if (step.methodName === 'when') return undefined
    if (step.methodName !== 'with') continue
    if (step.argumentsList.length < MIN_WITH_ARGUMENTS) return undefined

    const patterns = step.argumentsList.slice(0, -1)
    for (const pattern of patterns) {
      const key = extractSingleLiteralKey(pattern)
      if (!key) return undefined
      if (sharedKey === undefined) sharedKey = key
      else if (sharedKey !== key) return undefined
    }
    branchCount += 1
  }

  return branchCount >= MIN_DISCRIMINANT_BRANCHES ? sharedKey : undefined
}

function suggestedMatchByApi(kind: MatcherKind, key: string) {
  if (kind === 'match.promise') return `matchBy.promise(source, '${key}')`
  if (kind === 'match.handler') return `matchBy.handler<T>()('${key}')`
  return `matchBy(value, '${key}')`
}

function shouldCheckSwitch(options: readonly unknown[]) {
  const first = options[0]
  return typeof first === 'object' && first !== null && 'checkSwitch' in first && first.checkSwitch === true
}

export const preferMatchByRule: TsMatchRuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Prefer matchBy(...) when every branch matches a single literal discriminant key.',
      url: 'https://github.com/OpenWaggle/ts-match#matchby',
    },
    schema: [
      {
        type: 'object',
        properties: {
          checkSwitch: { type: 'boolean' },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      preferMatchByChain: `All .with(...) branches match literal property "{{key}}". Prefer {{suggestion}} for clearer, faster discriminant dispatch. See ${SKILL_POINTER}.`,
      preferMatchBySwitch: `Prefer matchBy({{object}}, '{{path}}') from '@openwaggle/ts-match' over switch ({{full}}) for exhaustive discriminant dispatch. See ${SKILL_POINTER}.`,
    },
  },
  create(context) {
    const matchers = createImportedMatchers()
    const checkSwitch = shouldCheckSwitch(context.options)

    return {
      ImportDeclaration(node) {
        recordTsMatchImport(node, matchers)
      },
      CallExpression(node) {
        const kind = classifyMatcherRootCall(node, matchers)
        if (kind !== 'match' && kind !== 'match.promise' && kind !== 'match.handler') return

        const chain = collectMatcherChain(node, kind)
        const key = findSharedDiscriminantKey(chain.steps)
        if (!key) return

        context.report({
          node,
          messageId: 'preferMatchByChain',
          data: {
            key,
            suggestion: suggestedMatchByApi(kind, key),
          },
        })
      },
      SwitchStatement(node) {
        if (!checkSwitch) return
        const memberPath = extractStaticMemberPath(getAstChild(node, 'discriminant'))
        if (!memberPath) return

        context.report({
          node,
          messageId: 'preferMatchBySwitch',
          data: {
            object: memberPath.rootObjectText,
            path: memberPath.propertyPath,
            full: memberPath.fullText,
          },
        })
      },
    }
  },
}
