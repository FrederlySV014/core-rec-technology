<?php

use App\Modules\Companies\Rules\ValidPhoneNumber;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Companies\Support\TaxIdValidators\PeruTaxIdValidator;

describe('PeruTaxIdValidator (SUNAT Modulo 11)', function () {
    test('accepts mathematically valid RUC 20, 10, 15, and 17 and infers taxpayer type', function () {
        $validator = new PeruTaxIdValidator;

        // 20601234565: 105 % 11 = 6 => 11-6 = 5
        expect($validator->validate('RUC', '20601234565'))->toBeNull()
            ->and($validator->inferTaxpayerType('RUC', '20601234565'))->toBe('legal_entity');

        // 10412345679: 123 % 11 = 2 => 11-2 = 9
        expect($validator->validate('RUC', '10412345679'))->toBeNull()
            ->and($validator->inferTaxpayerType('RUC', '10412345679'))->toBe('natural_business');

        // 20608889990: 253 % 11 = 0 => 11-0 = 11 => dv 0 (edge case 11 -> 0)
        expect($validator->validate('RUC', '20608889990'))->toBeNull();

        // 20609876541: 221 % 11 = 1 => 11-1 = 10 => dv 1 (edge case 10 -> 1)
        expect($validator->validate('RUC', '20609876541'))->toBeNull();

        // 15000000008: 1*5 + 5*4 = 25; 25 % 11 = 3 => 11-3 = 8
        expect($validator->validate('RUC', '15000000008'))->toBeNull()
            ->and($validator->inferTaxpayerType('RUC', '15000000008'))->toBe('special_entity');

        // 17000000000: 1*5 + 7*4 = 33; 33 % 11 = 0 => dv 0
        expect($validator->validate('RUC', '17000000000'))->toBeNull()
            ->and($validator->inferTaxpayerType('RUC', '17000000000'))->toBe('special_entity');
    });

    test('rejects invalid length, non-numeric, wrong prefix, and wrong Modulo 11 check digit', function () {
        $validator = new PeruTaxIdValidator;

        expect($validator->validate('RUC', '2060123456'))->not->toBeNull()
            ->and($validator->validate('RUC', '2060123456A'))->not->toBeNull()
            ->and($validator->validate('RUC', '30601234565'))->not->toBeNull()
            ->and($validator->validate('RUC', '20601234567'))->not->toBeNull()
            ->and($validator->validate('DNI', '41234567'))->toBeNull()
            ->and($validator->validate('DNI', '4123456'))->not->toBeNull();
    });
});

describe('LatamGenericTaxIdValidator & CountryFiscalRegistry', function () {
    test('validates multi-country tax identifiers accurately', function () {
        $co = CountryFiscalRegistry::validatorFor('CO');
        expect($co->validate('NIT', '9001234567'))->toBeNull()
            ->and($co->validate('NIT', '12345'))->not->toBeNull();

        $mx = CountryFiscalRegistry::validatorFor('MX');
        expect($mx->validate('RFC', 'XAXX010101000'))->toBeNull()
            ->and($mx->inferTaxpayerType('RFC', 'ABC010101AB1'))->toBe('legal_entity')
            ->and($mx->validate('RFC', 'INVALID'))->not->toBeNull();

        $cl = CountryFiscalRegistry::validatorFor('CL');
        // 76123456-? => 6*2+5*3+4*4+3*5+2*6+1*7+6*2+7*3 = 12+15+16+15+12+7+12+21 = 110 => 110%11=0 => dv=0
        expect($cl->validate('RUT', '761234560'))->toBeNull()
            ->and($cl->validate('RUT', '761234569'))->not->toBeNull();

        $ec = CountryFiscalRegistry::validatorFor('EC');
        expect($ec->validate('RUC', '1790012345001'))->toBeNull()
            ->and($ec->validate('RUC', '1790012345000'))->not->toBeNull();
    });

    test('InputSanitizer strips HTML, control characters, and extra spaces', function () {
        expect(InputSanitizer::cleanText("  <script>alert(1)</script>  Empresa   <b>SAC</b> \x07 "))
            ->toBe('alert(1) Empresa SAC')
            ->and(InputSanitizer::cleanTaxId(' 2060 123 4565 '))->toBe('20601234565')
            ->and(InputSanitizer::cleanEmail('  ADMIN@Empresa.PE '))->toBe('admin@empresa.pe')
            ->and(InputSanitizer::cleanDigits(' 15 01 01 '))->toBe('150101')
            ->and(InputSanitizer::cleanText('   '))->toBeNull();
    });

    test('InputSanitizer normalizes international phone numbers and ValidPhoneNumber enforces rules', function () {
        expect(InputSanitizer::normalizeInternationalPhone('987654321', 'PE'))->toBe('+51 987 654 321')
            ->and(InputSanitizer::normalizeInternationalPhone('+51 (999) 888-777', 'PE'))->toBe('+51 999 888 777')
            ->and(InputSanitizer::normalizeInternationalPhone('+573001234567', 'PE'))->toBe('+57 300 123 4567')
            ->and(InputSanitizer::normalizeInternationalPhone('+525512345678', 'MX'))->toBe('+52 55 1234 5678')
            ->and(InputSanitizer::normalizeInternationalPhone('+12025550143', 'US'))->toBe('+1 202 555 0143')
            ->and(InputSanitizer::normalizeInternationalPhone('999ABC111', 'PE'))->toBe('999ABC111');

        $runPhoneRule = static function (string $country, string $phone): ?string {
            $error = null;
            (new ValidPhoneNumber($country))->validate('contact_phone', $phone, static function (string $msg) use (&$error): void {
                $error = $msg;
            });

            return $error;
        };

        expect($runPhoneRule('PE', '+51 987 654 321'))->toBeNull()
            ->and($runPhoneRule('PE', '+51 887 654 321'))->not->toBeNull()
            ->and($runPhoneRule('PE', '+51 987 ABC 321'))->not->toBeNull()
            ->and($runPhoneRule('PE', '+57 300 123 4567'))->toBeNull();
    });
});
