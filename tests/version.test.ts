import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageKind, isNewer } from '#lib/version.ts';

test('versions comparées nombre par nombre', () => {
	assert.equal(isNewer('1.10.0', '1.9.3'), true);
	assert.equal(isNewer('v1.0.1', '1.0.0'), true);
	assert.equal(isNewer('1.0.0', '1.0.0'), false);
	assert.equal(isNewer('1.0.0', '1.1.0'), false);
	assert.equal(isNewer('2.0.0', '2.0.0-rc1'), true);
	assert.equal(isNewer('2.0.0-rc1', '2.0.0'), false);
});

test('étiquettes d’image : suivie, figée ou construite sur place', () => {
	const image = 'ghcr.io/exemple/noscomptes';
	assert.equal(imageKind(undefined), 'local');
	assert.equal(imageKind('noscomptes:local'), 'local');
	for (const ref of [image, `${image}:latest`, `${image}:main`, 'localhost:5000/noscomptes', `${image}:1`, `${image}:1.2`]) assert.equal(imageKind(ref, '1.2.3'), 'suivie', ref);
	for (const ref of [`${image}:1.0.0`, `${image}:v1.0.0`, `${image}@sha256:abc`, `${image}:1.1`, `${image}:2`]) assert.equal(imageKind(ref, '1.2.3'), 'figee', ref);
});
