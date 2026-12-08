<?php

namespace App\Services;

/**
 * Cliente del catálogo de esquema y mapa de relaciones (DataMind Core, spec 020).
 * Las rutas que recibe `call()` incluyen la conexión: `/{connectionId}/graph`, `/{connectionId}/objects`, etc.
 */
class SchemaGraphClient extends KnowledgeGraphClient
{
    protected function resourcePath(): string
    {
        return '/schema-graph';
    }
}
