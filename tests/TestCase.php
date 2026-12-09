<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Salvaguarda: las pruebas (RefreshDatabase) borran y recrean la base. Si la configuración en caché
     * (bootstrap/cache/config.php) u otra causa las apunta a una base real, se niegan a correr.
     */
    public function createApplication()
    {
        $app = parent::createApplication();
        $conn = $app['config']->get('database.default');
        $db = (string) $app['config']->get("database.connections.$conn.database");
        if ($conn !== 'sqlite' || $db !== ':memory:') {
            throw new \RuntimeException(
                "Pruebas detenidas: apuntan a la base real ({$conn}: {$db}) y la borrarían. "
                . 'Ejecuta `php artisan config:clear` (la caché de configuración ignora phpunit.xml).'
            );
        }
        return $app;
    }
}
