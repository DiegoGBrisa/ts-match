import { getAstChild, getAstNodeArray, getStringProp, isAstNode } from '../ast.js'
import type { TsMatchAstNode } from '../types.js'

export const STATEMENT_LIST_KEYS: Readonly<Record<string, string>> = {
  BlockStatement: 'body',
  Program: 'body',
  StaticBlock: 'body',
  SwitchCase: 'consequent',
}

export const FUNCTION_BOUNDARY_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])

const SCOPE_BOUNDARY_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'BlockStatement',
  'StaticBlock',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'SwitchStatement',
  'CatchClause',
])

const VAR_SCOPE_BOUNDARY_TYPES = new Set([...FUNCTION_BOUNDARY_TYPES, 'StaticBlock'])

function patternDeclaresName(pattern: TsMatchAstNode | undefined, targetName: string): boolean {
  if (!pattern) return false
  if (pattern.type === 'Identifier') return getStringProp(pattern, 'name') === targetName
  if (pattern.type === 'AssignmentPattern') return patternDeclaresName(getAstChild(pattern, 'left'), targetName)
  if (pattern.type === 'RestElement') return patternDeclaresName(getAstChild(pattern, 'argument'), targetName)
  if (pattern.type === 'ArrayPattern') {
    return getAstNodeArray(pattern, 'elements').some((el) => patternDeclaresName(el, targetName))
  }
  if (pattern.type === 'ObjectPattern') {
    return getAstNodeArray(pattern, 'properties').some((prop) =>
      patternDeclaresName(prop.type === 'Property' ? getAstChild(prop, 'value') : prop, targetName),
    )
  }
  return false
}

function lexicalDeclarationDeclaresName(statement: TsMatchAstNode, targetName: string) {
  if (statement.type === 'VariableDeclaration') {
    if (getStringProp(statement, 'kind') === 'var') return false
    return getAstNodeArray(statement, 'declarations').some((decl) =>
      patternDeclaresName(getAstChild(decl, 'id'), targetName),
    )
  }
  if (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration') {
    return patternDeclaresName(getAstChild(statement, 'id'), targetName)
  }
  return false
}

function functionBodyDeclaresVar(node: TsMatchAstNode, targetName: string): boolean {
  if (node.type === 'VariableDeclaration' && getStringProp(node, 'kind') === 'var') {
    if (
      getAstNodeArray(node, 'declarations').some((decl) => patternDeclaresName(getAstChild(decl, 'id'), targetName))
    ) {
      return true
    }
  }
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue
    const child = node[key]
    if (isAstNode(child) && !VAR_SCOPE_BOUNDARY_TYPES.has(child.type) && functionBodyDeclaresVar(child, targetName)) {
      return true
    }
    if (
      Array.isArray(child) &&
      child.some(
        (item) =>
          isAstNode(item) && !VAR_SCOPE_BOUNDARY_TYPES.has(item.type) && functionBodyDeclaresVar(item, targetName),
      )
    ) {
      return true
    }
  }
  return false
}

export function blockDeclaresName(block: TsMatchAstNode, targetName: string): boolean {
  const listKey = STATEMENT_LIST_KEYS[block.type]
  if (listKey === undefined) return false
  return getAstNodeArray(block, listKey).some((stmt) => lexicalDeclarationDeclaresName(stmt, targetName))
}

function switchShadowsName(node: TsMatchAstNode, targetName: string) {
  for (const switchCase of getAstNodeArray(node, 'cases')) {
    if (getAstNodeArray(switchCase, 'consequent').some((stmt) => lexicalDeclarationDeclaresName(stmt, targetName))) {
      return true
    }
  }
  return false
}

function functionShadowsName(node: TsMatchAstNode, targetName: string) {
  const id = getAstChild(node, 'id')
  if (id && patternDeclaresName(id, targetName)) return true
  if (getAstNodeArray(node, 'params').some((param) => patternDeclaresName(param, targetName))) return true
  const body = getAstChild(node, 'body')
  return body ? functionBodyDeclaresVar(body, targetName) : false
}

function scopeNodeShadowsName(node: TsMatchAstNode, targetName: string) {
  if (node.type === 'CatchClause') return patternDeclaresName(getAstChild(node, 'param'), targetName)
  if (FUNCTION_BOUNDARY_TYPES.has(node.type)) return functionShadowsName(node, targetName)
  if (node.type === 'ForStatement') {
    const init = getAstChild(node, 'init')
    return init ? lexicalDeclarationDeclaresName(init, targetName) : false
  }
  if (node.type === 'ForInStatement' || node.type === 'ForOfStatement') {
    const left = getAstChild(node, 'left')
    return left ? lexicalDeclarationDeclaresName(left, targetName) : false
  }
  if (node.type === 'SwitchStatement') return switchShadowsName(node, targetName)
  if (node.type === 'StaticBlock') {
    return blockDeclaresName(node, targetName) || functionBodyDeclaresVar(node, targetName)
  }
  if (node.type === 'BlockStatement') return blockDeclaresName(node, targetName)
  return false
}

function isReferenceIdentifier(node: TsMatchAstNode, targetName: string) {
  if (node.type !== 'Identifier' || getStringProp(node, 'name') !== targetName) return false
  const parent = node.parent
  const isPropertyKey =
    parent &&
    isAstNode(parent) &&
    parent.type === 'MemberExpression' &&
    getAstChild(parent, 'property') === node &&
    parent.computed !== true
  return !isPropertyKey
}

export function collectIdentifierReferences(node: TsMatchAstNode, targetName: string, out: TsMatchAstNode[]) {
  if (SCOPE_BOUNDARY_TYPES.has(node.type) && scopeNodeShadowsName(node, targetName)) return
  if (isReferenceIdentifier(node, targetName)) out.push(node)

  for (const key of Object.keys(node)) {
    if (key === 'parent') continue
    const child = node[key]
    if (isAstNode(child)) collectIdentifierReferences(child, targetName, out)
    else if (Array.isArray(child)) {
      for (const item of child) {
        if (isAstNode(item)) collectIdentifierReferences(item, targetName, out)
      }
    }
  }
}
