import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCsv, parseCsv, normalizeFront, cardKey, sameDeckName } from '../js/csv.js';

const H = 'front,back,pron,pos,forms,collocations,example,example_ko,nuance,note\n';

test('parses quoted comma, "" and newline', () => {
  const { cards, fatal } = parseCsv(H + 'abandon,"버리다, ""포기""\n하다",/əˈbændən/,v.,a|b,,,,,\n');
  assert.equal(fatal, null);
  assert.equal(cards[0].back, '버리다, "포기"\n하다');
  assert.deepEqual(cards[0].forms, ['a', 'b']);
});

test('header case, order, spaces, unknown column, missing optional', () => {
  const { cards } = parseCsv(' Back ,extra,FRONT\n뜻,x,word\n');
  assert.deepEqual(cards[0], { front: 'word', back: '뜻', pron: '', pos: '', forms: [], collocations: [], example: '', example_ko: '', nuance: '', note: '' });
});

test('CRLF and BOM', () => {
  const buf = new TextEncoder().encode('﻿front,back\r\napple,사과\r\n');
  const { cards } = parseCsv(decodeCsv(buf));
  assert.deepEqual([cards[0].front, cards[0].back], ['apple', '사과']);
});

test('EUC-KR fallback', () => {
  // "front,back\napple,가\n" with 가 = 0xB0 0xA1
  const bytes = new Uint8Array([...new TextEncoder().encode('front,back\napple,'), 0xb0, 0xa1, 0x0a]);
  assert.equal(parseCsv(decodeCsv(bytes)).cards[0].back, '가');
});

test('pipe split trims and drops empty', () => {
  const { cards } = parseCsv('front,back,collocations\na,b, x | |y \n');
  assert.deepEqual(cards[0].collocations, ['x', 'y']);
});

test('row errors: empty required, duplicate by normalized front', () => {
  const { cards, errors } = parseCsv('front,back\nApple,사과\n,뜻\nx,\n apple ,중복\n');
  assert.equal(cards.length, 1);
  assert.deepEqual(errors, [
    { row: 3, reason: 'front 없음' },
    { row: 4, reason: 'back 없음' },
    { row: 5, reason: 'front 중복' },
  ]);
});

test('fatal: missing column, no cards', () => {
  assert.equal(parseCsv('front,meaning\na,b\n').fatal, 'back 열이 없습니다');
  assert.equal(parseCsv('back\nb\n').fatal, 'front 열이 없습니다');
  assert.equal(parseCsv('front,back\n,\n').fatal, '카드가 없습니다');
});

test('blank lines are ignored', () => {
  assert.equal(parseCsv('front,back\n\na,b\n\n').cards.length, 1);
});

test('cardKey normalizes', () => {
  assert.equal(normalizeFront('  Look   Forward to '), 'look forward to');
  assert.equal(cardKey('D', 'Abandon '), cardKey('D', 'abandon'));
  assert.equal(sameDeckName(' Verbs ', 'verbs'), true);
});
