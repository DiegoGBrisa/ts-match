import {
  collectMatcherChain,
  extractStaticMemberPath,
  formatMatchByPathArgument,
  getAstChild,
  getAstNodeArray,
  getStaticPropertyName,
  getStringProp,
  isAstNode,
  SKILL_POINTER,
  unwrapTypeExpression,
  type ChainedCallStep,
  type MatcherKind,
} from '../ast.js'
import {
  classifyMatcherRootCall,
  createImportedMatchers,
  recordTsMatchImport,
  recordTsMatchRequire,
} from '../imports.js'
import type { TsMatchAstNode, TsMatchRuleModule } from '../types.js'

const MIN_DISCRIMINANT_BRANCHES = 2
const MIN_WITH_ARGUMENTS = 2
const EXHAUSTIVE_TERMINALS = new Set(['exhaustive', 'safeExhaustive'])

function isDiscriminantLiteralValue(node: TsMatchAstNode | undefined) {
  const unwrapped = unwrapTypeExpression(node)
  if (!unwrapped) return false
  if (unwrapped.type === 'Literal') {
    const literal = unwrapped.value
    return (
      typeof literal === 'string' || typeof literal === 'number' || typeof literal === 'boolean' || literal === null
    )
  }
  if (unwrapped.type === 'Identifier') return getStringProp(unwrapped, 'name') === 'undefined'
  if (unwrapped.type === 'TemplateLiteral') return getAstNodeArray(unwrapped, 'expressions').length === 0
  if (unwrapped.type === 'UnaryExpression' && (unwrapped.operator === '-' || unwrapped.operator === '+')) {
    const arg = unwrapTypeExpression(getAstChild(unwrapped, 'argument'))
    return arg?.type === 'Literal' && typeof arg.value === 'number'
  }
  return false
}

function getStaticStringKey(key: TsMatchAstNode | undefined, computed: boolean) {
  if (!key) return undefined
  if (!computed && key.type === 'Identifier') return getStringProp(key, 'name')
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value
  if (computed && key.type === 'TemplateLiteral') return getStaticPropertyName(key, true)
  return undefined
}

function extractSingleLiteralKey(pattern: TsMatchAstNode) {
  const unwrapped = unwrapTypeExpression(pattern)
  if (!unwrapped || unwrapped.type !== 'ObjectExpression') return undefined
  const properties = getAstNodeArray(unwrapped, 'properties')
  if (properties.length !== 1) return undefined

  const property = properties[0]
  if (!property || property.type !== 'Property' || property.shorthand === true || property.method === true) {
    return undefined
  }

  const keyName = getStaticStringKey(getAstChild(property, 'key'), property.computed === true)
  if (!keyName) return undefined
  return isDiscriminantLiteralValue(getAstChild(property, 'value')) ? keyName : undefined
}

function findSharedDiscriminantKey(steps: readonly ChainedCallStep[]) {
  const isExhaustive = steps.some((step) => EXHAUSTIVE_TERMINALS.has(step.methodName))
  if (!isExhaustive) return undefined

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
  const pathArg = formatMatchByPathArgument([key])
  if (kind === 'match.promise') return `matchBy.promise(source, ${pathArg})`
  if (kind === 'match.handler') return `matchBy.handler<T>()(${pathArg})`
  return `matchBy(value, ${pathArg})`
}

function shouldCheckSwitch(options: readonly unknown[]) {
  const first = options[0]
  return typeof first === 'object' && first !== null && 'checkSwitch' in first && first.checkSwitch === true
}

export const preferMatchByRule: TsMatchRuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Prefer matchBy(...) when every exhaustive branch matches a single literal discriminant key.',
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
      preferMatchBySwitch: `Prefer matchBy({{object}}, {{path}}) from '@openwaggle/ts-match' over switch ({{full}}) for exhaustive discriminant dispatch. See ${SKILL_POINTER}.`,
    },
  },
  create(context) {
    const matchers = createImportedMatchers()
    const checkSwitch = shouldCheckSwitch(context.options)
    const callNodes: TsMatchAstNode[] = []

    return {
      ImportDeclaration(node) {
        if (isAstNode(node)) recordTsMatchImport(node, matchers)
      },
      VariableDeclarator(node) {
        if (isAstNode(node)) recordTsMatchRequire(node, matchers)
      },
      CallExpression(node) {
        if (isAstNode(node)) callNodes.push(node)
      },
      'Program:exit'() {
        for (const node of callNodes) {
          const kind = classifyMatcherRootCall(node, matchers, context)
          if (kind !== 'match' && kind !== 'match.promise' && kind !== 'match.handler') continue

          const chain = collectMatcherChain(node, kind)
          const key = findSharedDiscriminantKey(chain.steps)
          if (!key) continue

          context.report({
            node,
            messageId: 'preferMatchByChain',
            data: {
              key,
              suggestion: suggestedMatchByApi(kind, key),
            },
          })
        }
      },
      SwitchStatement(node) {
        if (!checkSwitch || !isAstNode(node)) return
        const memberPath = extractStaticMemberPath(getAstChild(node, 'discriminant'))
        if (!memberPath) return

        context.report({
          node,
          messageId: 'preferMatchBySwitch',
          data: {
            object: memberPath.rootObjectText,
            path: memberPath.pathArgumentText,
            full: memberPath.fullText,
          },
        })
      },
    }
  },
}
