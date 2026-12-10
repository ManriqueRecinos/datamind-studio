<?php

use App\Http\Controllers\FlowController;
use Illuminate\Support\Facades\Route;

// Visor de flujo e ingesta (muestra SQL y escribe conocimiento: requiere chat.train)
Route::middleware(['auth', 'permission:chat.train'])->prefix('flow')->name('flow.')->controller(FlowController::class)->group(function () {
    Route::get('/', 'index')->name('index');
    Route::post('/run', 'run')->name('run');
    Route::post('/preview', 'preview')->name('preview');
    Route::post('/ingest', 'ingest')->name('ingest');
});
