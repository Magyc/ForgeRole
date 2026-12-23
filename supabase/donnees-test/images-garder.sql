-- Les images du jeu de données gardent toujours la même adresse. Quand l'ancien jeu est effacé, la base note ses fichiers
-- à supprimer : sans ceci, le ménage emporterait les images que le nouveau jeu vient de redéposer.
delete from public.fichiers_a_supprimer
where chemin ~ '/donnees-test-[^/]+$' and chemin ~ '(^|/)[abc]0000000-0000-4000-8000-';
