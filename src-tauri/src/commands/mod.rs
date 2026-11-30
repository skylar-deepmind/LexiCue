pub mod annotations;
pub mod chinese;
pub mod collins;
pub mod dictionary;
pub mod english;
pub mod export;
pub mod files;
pub mod frequency_baseline;
pub mod german;
pub mod import;
pub mod language;
pub(crate) mod library_attachments;
pub mod ollama;
pub mod phrases;
pub mod reviews;
pub mod source_media;
pub mod stats;
pub mod sync;
pub mod tags;
pub mod updater;
pub mod words;
pub mod youtube;
#[cfg(target_os = "android")]
pub mod youtube_android;
#[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
mod youtube_attempt;
#[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
pub mod youtube_cover;
#[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
pub mod youtube_import;
#[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
mod youtube_import_tools;

pub mod gemma;

pub mod dictionary_init;

pub mod local_material_audio;
pub mod materials;
pub mod reader;
pub mod saved;

pub mod history;

#[cfg(test)]
mod reading_bridge_test;

pub mod recall;

pub mod example;

pub mod cambridge;
pub mod free_dictionary;
// Historical archive/recall normalization and migration fixtures remain available.
// Live lookup IPC is exclusively dictionary_packs; these legacy parser helpers
// are deliberately not registered as application commands.
#[allow(dead_code)]
pub mod longman;

pub mod translation;
pub mod tts;

pub mod document_source;
#[cfg(test)]
pub(crate) mod document_source_tests;

#[cfg(test)]
mod slice3_fixture_test;
pub mod webpage;

pub mod ios_reading;

pub mod dictionary_packs;
pub mod wiktionary_local;
