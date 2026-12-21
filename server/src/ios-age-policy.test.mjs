import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('native age decisions distinguish refusal, ambiguous signals, withdrawals and feature restrictions',
  { skip: process.platform !== 'darwin' && 'Requires the Apple Swift toolchain' }, () => {
    const policy = readFileSync(new URL('../../ios/AirportChaosAgePolicy.swift', import.meta.url), 'utf8');
    const result = spawnSync('xcrun', ['swift', '-'], { encoding: 'utf8', input: policy + `
typealias Age = AirportChaosAgePolicy
precondition(Age.shared(lower: nil, upper: 13) == .child)
precondition(Age.shared(lower: nil, upper: nil) == .unavailable)
precondition(Age.shared(lower: 12, upper: 16) == .unavailable)
precondition(Age.shared(lower: 16, upper: 13) == .unavailable)
precondition(Age.declined(.optional, significantChange: false) == .localChoice)
precondition(Age.declined(.required, significantChange: false) == .required)
precondition(Age.declined(.optional, significantChange: true) == .unavailable)
precondition(Age.declined(.undetermined, significantChange: false) == .unavailable)
for (lower,upper) in [(13,16), (16,18), (18,nil)] as [(Int,Int?)] {
    let eligible = Age.shared(lower: lower, upper: upper) == .eligible
    precondition(eligible)
    for supported in [true,false] {
        for consent in ["denied", "permitted", "unsupported", nil] {
            for active in [true,false] {
                for restricted in [true,false] {
                    let flags = Age.activation(eligible: eligible, foreground: active,
                        supportsAppTransaction: supported, consent: consent, canPay: !restricted,
                        communicationLimits: restricted)
                    let allowed = active && (supported ? consent == "permitted" : consent == "unsupported")
                    for key in ["gameplay","accounts","ads","multiplayer","sponsorship","enrollment"] {
                        precondition(flags[key] == allowed)
                    }
                    precondition(flags["directInvites"] == (allowed && !restricted))
                    precondition(flags["purchases"] == (allowed && !restricted))
                    precondition(flags["optionalData"] == false)
                }
            }
        }
    }
}
precondition(!Age.activation(eligible: false, foreground: true, supportsAppTransaction: true,
    consent: "permitted", canPay: true, communicationLimits: false).values.contains(true))
` });
    assert.equal(result.status, 0, result.stderr);
  });
